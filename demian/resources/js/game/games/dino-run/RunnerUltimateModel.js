import { seededRandom } from './DinoRunModel.js';
import { RUNNER_TICK, ULTIMATE_RULES as rules, ultimateDistance, ultimateSpeed, ultimatePressure } from './RunnerUltimateRules.js';
import { advanceRunnerBody, newRunnerBody, sweptOverlap, ultimateBodyBounds } from './RunnerUltimatePhysics.js';
import { hazardBounds, hazardPose, hitsRunner, lessonEncounter, nextEncounterTick, nextRunnerEncounter, platformHeight, runnerSurfaces } from './RunnerUltimateCourse.js';
import RunnerUltimateScore from './RunnerUltimateScore.js';

const mix = (a, b, alpha) => a + (b - a) * alpha;

export default class RunnerUltimateModel {
    constructor(seed, lesson = null) {
        this.seed = seed >>> 0;
        this.random = seededRandom(this.seed);
        this.profile = rules;
        this.status = 'ready';
        this.tick = 0;
        this.score = 0;
        this.passed = 0;
        this.hitBy = null;
        this.hitObstacle = null;
        this.endReason = null;
        this.body = newRunnerBody();
        this.scoring = new RunnerUltimateScore();
        this.course = [];
        this.nextEncounter = rules.leadTicks;
        this.previousKind = null;
        this.sequence = 0;
        if (lesson) {
            this.status = 'running';
            this.nextEncounter = Infinity;
            this.course.push(lessonEncounter(lesson));
        }
        this.previousY = 0;
        this.landingTime = 0;
    }

    get difficulty() { return ultimatePressure(this.tick); }
    get time() { return this.tick * RUNNER_TICK; }
    get speed() { return ultimateSpeed(this.tick); }
    get distance() { return ultimateDistance(this.tick); }
    get y() { return this.body.y; }
    get vy() { return this.body.vy; }
    get duck() { return this.body.duck; }
    get grounded() { return this.body.surface !== null; }

    playerBounds() {
        return { ...ultimateBodyBounds(0, this.y, this.duck), x: rules.playerX - rules.bodyWidth / 2 };
    }

    prepareCourse() {
        while (this.nextEncounter <= this.tick + rules.leadTicks) {
            const encounter = nextRunnerEncounter(this.nextEncounter, this.random, this.previousKind);
            this.course.push(encounter);
            this.previousKind = encounter.kind;
            this.nextEncounter = nextEncounterTick(this.nextEncounter, this.random, encounter.kind, ++this.sequence);
        }
    }

    step(_dt, input = {}) {
        if (this.status === 'over' || (this.status === 'ready' && !input.jump)) return;
        this.status = 'running';
        this.previousY = this.y;
        const previousDistance = this.distance;
        this.tick++;
        this.prepareCourse();
        const distance = this.distance;
        this.scoring.advance(this.tick);
        advanceRunnerBody(this.body, runnerSurfaces(this.course, distance, this.tick), input);
        this.landingTime = this.body.launched ? 0 : Math.max(0, this.landingTime - RUNNER_TICK);
        if (this.body.landingSpeed >= 200) this.landingTime = this.body.landingSpeed >= 740 ? .23 : .16;

        const player = ultimateBodyBounds(previousDistance, this.previousY, this.duck);
        const next = ultimateBodyBounds(distance, this.y, this.duck);
        if (this.y < rules.fallLimit) this.end('fall');
        if (this.status === 'running') this.resolveEncounters(player, next);
        this.score = this.scoring.total(distance);
        if (this.tick >= rules.maxTicks && this.status === 'running') this.end('time-limit');
        while (this.course.length && this.course[0].anchor < this.tick - rules.exitTicks) this.course.shift();
    }

    resolveEncounters(player, next) {
        for (const encounter of this.course) {
            for (const hazard of encounter.hazards) {
                if (hazard.scored) continue;
                const hitbox = hazardBounds(hazard, this.tick);
                if (hitsRunner(player, next, hazard, this.tick)) {
                    this.hitObstacle = { appearance: hazard.appearance, response: hazard.response };
                    this.hitBy = hazard.attacker ?? null;
                    this.end(this.hitBy ? 'attack' : 'collision');
                    return;
                }
                if (hazard.appearance !== 'stride' && next.x < hitbox.x + hitbox.w && next.x + next.w > hitbox.x) {
                    const clearance = Math.max(next.y - hitbox.y - hitbox.h, hitbox.y - next.y - next.h, 0);
                    hazard.clearance = Math.min(hazard.clearance ?? Infinity, clearance);
                }
                if (hitbox.x + hitbox.w < next.x) {
                    hazard.scored = true;
                    this.passed++;
                    if (hazard.clearance <= 4) this.scoring.award('perfectDodges', 15, this.tick);
                    else if (hazard.clearance <= rules.nearMissDistance) this.scoring.award('nearMisses', 10, this.tick);
                }
            }
            if (encounter.gap && !encounter.passed && next.x > encounter.gap.x + encounter.gap.w && this.grounded) {
                encounter.passed = true;
                this.passed++;
            }
            if (this.body.surface === encounter.anchor && this.body.landingSpeed >= 200 && this.body.landingSpeed <= 660 && !encounter.landed) {
                encounter.landed = true;
                this.scoring.award('perfectLandings', 10, this.tick);
            }
            for (const pickup of encounter.pickups) {
                if (!pickup.collected && sweptOverlap(player, next, pickup, pickup)) {
                    pickup.collected = true;
                    this.scoring.award('pickups', pickup.value, this.tick);
                }
            }
        }
    }

    end(reason) {
        this.status = 'over';
        this.endReason = reason;
    }

    get obstacles() {
        return this.course.flatMap(encounter => {
            const hazards = encounter.hazards.map(hazard => ({ ...hazard, ...hazardPose(hazard, this.tick) }));
            if (encounter.gap) hazards.push({ ...encounter.gap, type: 'gap', response: 'jump', scored: encounter.passed });
            return hazards.map(hazard => ({ ...hazard, x: rules.playerX + hazard.x - this.distance }));
        });
    }

    snapshot(alpha = 1) {
        const previousTick = Math.max(0, this.tick - 1);
        const t = Math.min(1, Math.max(0, alpha));
        const distance = mix(ultimateDistance(previousTick), this.distance, t);
        const screenX = x => rules.playerX + x - distance;
        const obstacles = [], gaps = [], platforms = [], pickups = [];
        for (const encounter of this.course) {
            const { hazards, gap, platform } = encounter;
            for (const hazard of hazards) {
                const previous = hazardPose(hazard, previousTick);
                const current = hazardPose(hazard, this.tick);
                obstacles.push({ ...hazard, x: screenX(mix(previous.x, current.x, t)), y: mix(previous.y, current.y, t) });
            }
            if (gap) gaps.push({ ...gap, x: screenX(gap.x) });
            if (platform) platforms.push({ ...platform, x: screenX(platform.x),
                y: mix(platformHeight(platform, previousTick), platformHeight(platform, this.tick), t) });
            for (const pickup of encounter.pickups) {
                if (!pickup.collected) pickups.push({ ...pickup, x: screenX(pickup.x) });
            }
        }
        return { distance, y: mix(this.previousY, this.y, t), obstacles, gaps, platforms, pickups };
    }
}
