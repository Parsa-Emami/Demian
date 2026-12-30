struct Trial { enum { Arena = 0, Rush = 1, Descent = 2, Echo = 3, Blade = 4, Nightmare = 5, Duel = 6, Titan = 7, Timed = 8, Stand = 9, Cafe = 10, Abyss = 11, Soul = 12, Tower = 13, Cup = 14 }; };
struct LanternTrial {
    int mode = 0;
    int hero = 0;
    int level = 1;
    int seed = 1;
    int tick = 0;
    int round = 0;
    int rooms = 1;
    int technique = 0;
    int phases = 3;
    int phase = 1;
    int age = 0;
    int result = 0;
    int x = 212;
    int y = 0;
    int vy = 0;
    int vx = 0;
    int facing = 1;
    int grounded = 1;
    int grace = 0;
    int land = 0;
    int hover = 0;
    int floated = 0;
    int jumpBuffer = 0;
    int attackBuffer = 0;
    int buffered = 0;
    int clip = 0;
    int elapsed = 0;
    int hp = 100;
    int energy = 30;
    int stamina = 100;
    int dash = 0;
    int dashWait = 0;
    int veil = 0;
    int veilWait = 0;
    int hurt = 0;
    int immune = 0;
    int guard = 0;
    int parry = 0;
    int counter = 0;
    int streak = 0;
    int charge = 0;
    int attack = 0;
    int attackAge = 0;
    int wind = 0;
    int duration = 0;
    int reach = 0;
    int power = 0;
    int chain = 0;
    int chainWait = 0;
    int enemy = 572;
    int enemyY = 0;
    int face = -1;
    int life = 100;
    int capacity = 100;
    int pattern = 0;
    int warning = 0;
    int windup = 0;
    int active = 0;
    int rest = 0;
    int aim = 0;
    int turn = 0;
    int decision = 0;
    int shots = 0;
    int bolt = 0;
    int boltDir = 0;
    int second = 0;
    int shock = 0;
    int clear = 0;
    int score = 0;
    int hits = 0;
    int damage = 0;
    int pauseTicks = 0;
    int event = 0;
    int bonus = 0;
    int risk = 0;
    int ap = 3;
    int ally = 0;
    int reserve = 100;
    int heals = 2;
    int checkpoint = 0;
    int stance = 0;
    int pending = 0;
    int rabbit = 178;
    int reveal = 0;
    int impact = 0;
    int contactX = 0;
    int contactY = 0;
    int plunge = 0;
    int rebound = 0;
    int shield = 0;
    int breach = 0;
    int phaseGlow = 0;
    int frost = 0;
    int frostX = 0;
    int followUp = 0;
    int echoX = 0;
    int feint = 0;
    int rushStart = 0;
    int launchY = 0;
    int rushHit = 0;
    int signature = 0;
    int falls = 0;

    void start(int kind, int actor, int difficulty, int value, int style) {
        this->mode = kind;
        this->hero = actor;
        this->level = difficulty;
        this->seed = (value & 32767) + 1;
        this->rooms = kind == Trial::Rush ? 10 : kind == Trial::Stand ? 12 : kind == Trial::Descent ? 9
            : kind == Trial::Cafe || kind == Trial::Tower ? 6 : kind == Trial::Nightmare ? 5
            : kind == Trial::Arena || kind == Trial::Blade || kind == Trial::Titan || kind == Trial::Abyss ? 1 : 3;
        this->technique = style;
        this->room();
    }

    int random() {
        this->seed = (this->seed * 25173 + 13849) & 65535;
        return this->seed;
    }

    void room() {
        const int m = this->mode;
        const int r = this->round;
        if (m == Trial::Rush) this->technique = r;
        if (m == Trial::Descent) this->technique = (r * 3 + 1) % 10;
        if (m == Trial::Echo) this->technique = 2 + r * 2;
        if (m == Trial::Blade) this->technique = 1;
        if (m == Trial::Nightmare || m == Trial::Stand) this->technique = (r * 7 + 2) % 10;
        if (m == Trial::Duel) this->technique = 2;
        if (m == Trial::Titan) this->technique = 4;
        if (m == Trial::Timed || m == Trial::Soul || m == Trial::Tower) this->technique = (r + 5) % 10;
        if (m == Trial::Cafe || m == Trial::Cup) this->technique = this->random() % 10;
        if (m == Trial::Abyss) this->technique = 8;
        this->phases = this->technique == 0 ? 2 : this->technique == 9 ? 5 : this->technique == 6 || this->technique == 8 ? 4 : 3;
        this->phase = 1;
        this->signature = this->technique;
        this->shield = this->duel() && this->technique == 4 ? 2 : 0;
        this->plunge = this->rebound = this->breach = this->phaseGlow = this->frost = this->followUp = 0;
        this->feint = this->rushHit = this->falls = this->pattern = 0;
        this->echoX = this->rushStart = this->frostX = this->launchY = 0;
        this->age = 0;
        this->reveal = r ? 18 : 30;
        this->impact = this->contactX = this->contactY = this->pauseTicks = 0;
        this->x = 176;
        this->rabbit = 142;
        this->facing = 1;
        this->enemy = 566;
        this->enemyY = 0;
        this->face = -1;
        this->y = this->vx = this->vy = this->land = this->grace = 0;
        this->grounded = 1;
        this->hover = this->floated = 0;
        this->warning = this->active = this->shots = this->turn = this->shock = this->clear = 0;
        this->guard = this->charge = this->counter = this->hurt = this->parry = this->immune = 0;
        this->dash = this->dashWait = this->veil = this->attack = this->attackBuffer = this->jumpBuffer = 0;
        this->chain = this->chainWait = this->clip = this->elapsed = this->pending = 0;
        this->decision = 240;
        this->rest = this->duel() ? 54 - 6 * this->level : 54;
        this->stamina = 100;
        this->ap = 3;
        this->capacity = 84 + this->level * 24 + this->phases * 8 + this->risk * 24;
        if (m == Trial::Arena) this->capacity += this->technique * 9 + this->level * 8;
        if (m == Trial::Descent && r % 3 != 2) this->capacity = 24 + 6 * this->level;
        if (m == Trial::Nightmare || m == Trial::Stand) this->capacity = 32 + r * 9 + (r % 3 == 2 ? 28 : 0);
        if (m == Trial::Timed || (m == Trial::Tower && r % 3 != 2)) this->capacity = 0;
        if (m == Trial::Blade) this->capacity = 5;
        this->life = this->capacity;
        if (m == Trial::Duel || m == Trial::Cup) this->hp = 100;
    }

    int duel() {
        return this->mode == Trial::Arena || this->mode == Trial::Rush;
    }

    int twin() {
        return this->duel() && this->signature == 7;
    }

    int nearest() {
        const int mirror = 800 - this->enemy;
        return this->twin() && this->abs(mirror - this->x) < this->abs(this->enemy - this->x) ? mirror : this->enemy;
    }

    int courtFrame() {
        if (!this->life) return 11;
        if (this->active) return this->active >= 4 ? 7 : 8;
        if (this->warning) return this->warning * 2 > this->windup ? 5 : 6;
        if (this->shock || this->breach > 44) return 9;
        if (this->phaseGlow) return 10;
        if (this->reveal) return 0;
        if (this->feint || (!this->rest && this->technique <= 4)) return 3 + ((this->age % 14) >= 7 ? 1 : 0);
        return 1 + ((this->age % 52) >= 26 ? 1 : 0);
    }

    int platforms() {
        return this->mode == Trial::Descent || this->mode == Trial::Timed || this->mode == Trial::Soul || this->mode == Trial::Tower;
    }

    int shelf(int index) {
        return 255 + index * 165 + (this->round % 2 == 0 ? 0 : 26);
    }

    int height(int index) {
        return this->mode == Trial::Tower ? 60 + index * 65 : (index == 1 ? 114 : 60);
    }

    void move(int mask) {
        const int axis = ((mask & 2) ? 1 : 0) - ((mask & 1) ? 1 : 0);
        if ((mask & 128) && !this->plunge && !this->grounded && !this->grace && !this->floated && !this->hurt && !this->dash && this->y > 30 && this->stamina >= 12) {
            this->hover = 18;
            this->floated = 1;
            this->stamina -= 12;
        } else if (mask & 128) this->jumpBuffer = 7;
        if (this->grounded) this->grace = 6;
        if (this->jumpBuffer && this->grace && !this->hurt && !this->dash) {
            this->vy = 16;
            this->grace = this->jumpBuffer = this->grounded = 0;
        }
        if (this->grace) this->grace--;
        if (this->jumpBuffer) this->jumpBuffer--;
        if (!this->dash && !this->attack && !this->hurt) {
            if (axis) this->facing = axis;
            else if (this->life) this->facing = this->nearest() < this->x ? -1 : 1;
        }
        if ((mask & 64) && this->rebound && !this->dashWait && this->stamina >= 19) {
            this->attack = this->plunge = this->rebound = 0;
            if (axis) this->facing = axis;
        }
        if ((mask & 64) && !this->dashWait && !this->hurt && !this->attack && this->stamina >= 19) {
            this->dash = 15;
            this->dashWait = 32;
            this->immune = 11;
            this->stamina -= 19;
            if (!(this->hero ^ this->ally) && !this->veilWait) {
                this->veil = 90;
                this->veilWait = 480;
            }
        }
        if (this->hurt) this->vx = this->hurt > 11 ? -this->facing * 3 : 0;
        else if (this->dash) this->vx = this->facing * (this->dash > 5 ? 10 : 4);
        else this->vx = axis * (this->attack || this->guard || this->charge ? 2 : 5);
        this->x = this->clamp(this->x + this->vx, 28, 772);
        const int old = this->y;
        if (this->dash || this->hurt) this->hover = 0;
        if (this->hover) {
            this->hover--;
            this->vy = 0;
        } else {
            this->y += this->vy;
            this->vy--;
        }
        int floor = 0;
        if (this->platforms()) {
            for (int i = 0; i < 3; i++) {
                const int ledge = this->height(i);
                if (this->abs(this->x - this->shelf(i)) <= 58 && old >= ledge && this->y <= ledge) floor = ledge;
            }
        }
        if (this->y <= floor) {
            if (!this->grounded) this->land = 4;
            this->y = floor;
            this->vy = 0;
            this->grounded = 1;
            this->floated = 0;
        } else this->grounded = 0;
        const int follow = this->x - this->facing * 36;
        this->rabbit = this->clamp(this->rabbit + this->clamp(follow - this->rabbit, -7, 7), 16, 784);
    }

    int abs(int n) { return n < 0 ? -n : n; }
    int clamp(int n, int low, int high) { return n < low ? low : n > high ? high : n; }

    void swing(int id, int windupTicks, int total, int range, int force, int cost) {
        if (this->stamina < cost) return;
        this->veil = this->charge = this->attackBuffer = 0;
        this->attack = id;
        this->wind = windupTicks;
        this->duration = total;
        this->attackAge = 0;
        this->stamina -= cost;
        this->power = force + this->bonus + this->stance * 3;
        this->reach = range;
        if (this->mode == Trial::Echo) this->ap--;
    }

    void actions(int mask) {
        if (this->attack && ++this->attackAge >= this->duration) this->plunge = this->attack = 0;
        if (mask & 3340) {
            this->attackBuffer = 7;
            this->buffered = mask;
        }
        this->guard = 0;
        if (this->hurt || this->dash || this->attack) {
            this->charge = 0;
            if (this->attackBuffer) this->attackBuffer--;
            return;
        }
        if (mask & 48) {
            this->guard = 1;
            this->attackBuffer = 0;
            this->veil = this->charge = 0;
            if (mask & 32) this->parry = this->level == 0 ? 10 : 6;
            return;
        }
        if (this->mode == Trial::Echo && (!this->ap || this->warning || this->active)) {
            this->attackBuffer = this->charge = 0;
            return;
        }
        if (mask & 512) {
            this->veil = 0;
            if (this->charge < 42) this->charge++;
            return;
        }
        if (!this->attackBuffer) return;
        const int key = this->buffered;
        this->attackBuffer--;
        if (key & 2048) {
            if (this->energy == 100 && this->stamina >= 10) {
                this->swing(19, 22, 66, 248, 68, 10);
                this->energy = 0;
            }
        } else if (key & 256) {
            if (this->mode == Trial::Soul && this->heals && this->energy >= 30 && this->hp < 100) {
                this->hp = this->clamp(this->hp + 30, 0, 100);
                this->heals--;
                this->energy -= 30;
                this->attackBuffer = 0;
            } else if (this->mode == Trial::Duel) {
                this->veil = 0;
                this->stance = 1 - this->stance;
                this->attackBuffer = 0;
            } else if (this->energy >= 40 && this->stamina >= 10) {
                this->swing(18, 10, 41, 160, 40, 10);
                this->energy -= 40;
            }
        } else if ((key & 1024) && this->charge >= 24) this->swing(20, 14, 42, 114, 38, 20);
        else if (key & 8) this->swing(11, 13, 41, 99, 28, 20);
        else if (this->counter) this->swing(21, 4, 22, 125, 34, 6);
        else if (!this->grounded) {
            const int overhead = this->abs(this->x - this->nearest()) <= 44;
            if (this->life && this->y - this->enemyY >= 64 && this->y - this->enemyY <= 160 && overhead && this->stamina >= 12) {
                this->swing(12, 4, 17, 44, 21, 12);
                this->plunge = 1;
                this->hover = 0;
                this->vy = -4;
            } else this->swing(12, 6, 26, 86, 18, 10);
        }
        else if (this->stamina >= 8) {
            this->chain = this->chainWait ? (this->chain + 1) % 3 : 0;
            this->chainWait = 38;
            if (this->chain == 2) this->swing(10, 8, 32, 96, 22, 8);
            else this->swing(8 + this->chain, 5, 20, 84, 14, 8);
        }
        if (key & 1024) this->charge = 0;
    }

    void strike() {
        if (!this->attack || this->attackAge != this->wind || !this->life || this->mode == Trial::Blade) return;
        const int target = this->nearest();
        const int distance = (target - this->x) * this->facing;
        const int altitude = this->y - this->enemyY;
        if (this->plunge) {
            if (this->abs(distance) > 44 || altitude < 36 || altitude > 140) return;
        } else if (distance < -19 || distance > this->reach || this->abs(altitude) > 79) return;
        if (this->mode == Trial::Titan && !this->counter && !(this->rest > 14 && this->turn > 0)) return;
        if (this->shield && distance * this->face * this->facing <= 0) {
            if (this->attack == 11 || this->attack == 20 || this->attack == 21 || this->attack == 19 || this->plunge) {
                this->shield = 0;
                this->breach = 56;
            } else {
                this->shield--;
                if (!this->shield) this->breach = 56;
                this->event = 3;
                this->pauseTicks = 2;
                return;
            }
        }
        const int before = this->life;
        this->life = this->clamp(this->life - this->power, 0, this->capacity);
        if (this->duel() && this->phase < this->phases) {
            const int gate = this->capacity * (this->phases - this->phase);
            while ((this->life + 1) * this->phases <= gate) this->life++;
        }
        this->hits++;
        this->impact = 5;
        this->contactX = target;
        this->contactY = this->enemyY + (this->plunge ? 68 : 38);
        this->score += before - this->life;
        this->energy = this->clamp(this->energy + 13, 0, 100);
        this->event = 1;
        this->pauseTicks = 3;
        this->shock = 7;
        if (this->attack == 12) {
            this->hover = this->grounded = 0;
            this->vy = this->plunge ? 13 : 10;
            if (this->plunge) {
                this->rebound = 10;
                this->floated = 0;
                this->falls++;
            }
        }
        if (!this->life) {
            this->warning = this->active = this->shots = this->frost = this->followUp = this->feint = this->phaseGlow = 0;
            this->enemyY = 0;
            return;
        }
        const int oldPhase = this->phase;
        while (this->phase < this->phases && this->life * this->phases <= this->capacity * (this->phases - this->phase)) this->phase++;
        if (this->phase != oldPhase && this->duel()) {
            this->phaseGlow = 24;
        }
    }

    void contact(int crush) {
        if (this->immune || this->hurt) return;
        if (this->parry) {
            this->counter = 34;
            this->parry = 0;
            this->energy = this->clamp(this->energy + 24, 0, 100);
            this->streak++;
            this->score += 32;
            this->event = 2;
            this->pauseTicks = 4;
            this->immune = 13;
            if (this->mode == Trial::Blade) this->life = this->clamp(5 - this->streak, 0, 5);
            return;
        }
        if (this->guard && !crush && this->stamina >= 15) {
            this->stamina -= 15;
            this->event = 3;
            return;
        }
        this->streak = 0;
        if (this->mode == Trial::Blade) this->life = 5;
        this->hurt = 17;
        this->immune = 40;
        this->attack = this->charge = this->veil = this->guard = this->plunge = this->rebound = 0;
        this->event = 4;
        this->pauseTicks = 3;
        const int loss = 8 + this->level * 4 + this->risk * 3 + this->stance * 3;
        this->hp = this->clamp(this->hp - loss, 0, 100);
        this->damage += loss;
    }

    void prepare() {
        const int style = this->technique;
        const int next = this->turn++;
        this->face = this->x < this->enemy ? -1 : 1;
        this->aim = this->x;
        this->rushStart = this->enemy;
        this->launchY = this->enemyY;
        this->rushHit = 0;
        if (style == 0) this->pattern = next % 2 ? 3 : 0;
        if (style == 1) this->pattern = next % 4;
        if (style == 2) this->pattern = next % 3 ? 2 : 0;
        if (style == 3) this->pattern = next % 2 ? 4 : 2;
        if (style == 4) this->pattern = next % 2 ? 0 : 1;
        if (style == 5) this->pattern = 4;
        if (style == 6) this->pattern = this->random() % 5;
        if (style == 7) this->pattern = 5;
        if (style == 8) this->pattern = next % 2 ? 4 : 3;
        if (style == 9) this->pattern = (next + this->phase) % 6;
        if (this->duel()) {
            if (style == 0 && this->phase == 2) this->pattern = next % 3 ? 3 : 0;
            if (style == 1 && this->phase == 3) this->pattern = next % 3 ? 0 : 1;
            if (style == 2 && this->phase >= 2) this->pattern = next % 3 ? 2 : 3;
            if (style == 3 && this->phase == 3 && next % 3 == 2) this->pattern = 5;
            if (style == 4 && !this->breach && !this->shield) this->shield = 2;
            if (style == 6) {
                if (this->phase == 1) this->pattern = next % 3 ? 4 : 3;
                if (this->phase == 2) this->pattern = next % 3 ? 5 : 4;
                if (this->phase >= 3) this->pattern = (this->random() + next) % 3 + 3;
            }
            if (style == 9 && this->phase > 1) this->signature = this->phase == 2 ? 2 : this->phase == 3 ? 5 : this->phase == 4 ? 7 : 8;
            if (style == 9 && this->phase > 1) this->pattern = this->phase == 2 ? 2 : this->phase == 3 ? 4 : this->phase == 4 ? 5 : (next % 2 ? 4 : 3);
            if (this->phase > 1 && next % (this->level == 2 ? 2 : 3) == 1) {
                if (this->signature == 1 || this->signature == 4 || this->signature == 8) {
                    this->pattern = 6;
                    this->aim = this->clamp(this->x, 48, 752);
                } else if (this->signature == 0 || this->signature == 5 || this->signature == 6) {
                    this->pattern = 7;
                } else {
                    this->pattern = 8;
                    this->aim = this->clamp(this->x, 144, 656);
                }
            }
        }
        if (this->mode == Trial::Abyss) this->pattern = 3;
        if (this->mode == Trial::Blade) this->pattern = next % 2 ? 3 : 0;
        this->windup = (this->pattern == 0 ? 28 : this->pattern == 2 ? 33 : 43)
            + 4 * (1 - this->level) - (this->phase - 1) * 2;
        if (this->duel() && style == 1 && next % 2 == 0) this->windup += 7;
        if (this->pattern == 6) this->windup = 44 - 5 * this->level;
        if (this->windup < 20) this->windup = 20;
        this->warning = this->windup;
    }

    int span() {
        if (this->pattern == 6) return 168;
        if (this->pattern == 7) return 64;
        if (this->pattern == 8) return 270;
        return this->pattern == 2 ? 207 : this->pattern == 1 ? 164 : 116;
    }

    void hazards() {
        if (this->frost) {
            this->frost--;
            if (this->abs(this->x - this->frostX) <= 58 && this->y < 20) {
                this->contact(1);
                this->frost = 0;
            }
        }
        if (this->followUp && !--this->followUp && this->abs(this->x - this->echoX) <= 42 && this->y < 42) this->contact(0);
        if (this->breach) this->breach--;
    }

    void fight() {
        if (!this->life) return;
        if (this->duel()) this->hazards();
        if (this->duel() && this->signature == 8 && this->pattern != 6 && (this->warning || this->active)) {
            this->enemyY = this->clamp(this->enemyY + 3, 0, 32 + this->phase * 12);
        }
        if (this->shots && this->pattern == 8) {
            this->bolt += 9;
            this->second -= 9;
            if (!this->rushHit && this->y < 31 && (this->abs(this->bolt - this->x) < 24 || this->abs(this->second - this->x) < 24)) {
                this->contact(0);
                this->rushHit = 1;
            }
            if (this->bolt >= this->aim + (this->span() >> 1)) this->shots = 0;
        } else if (this->shots) {
            this->bolt += this->boltDir * (5 + this->phase);
            this->second -= this->boltDir * (4 + this->phase);
            const int low = this->abs(this->bolt - this->x) < 24 && this->y < 31;
            const int high = this->shots == 2 && this->abs(this->second - this->x) < 24 && this->y > 20 && this->y < 98;
            if (low || high) {
                this->contact(0);
                if (low) this->bolt = 1600;
                if (high) this->second = 1600;
            }
            if ((this->bolt < 0 || this->bolt > 800) && (this->shots == 1 || this->second < 0 || this->second > 800)) this->shots = 0;
        }
        if (this->warning) {
            this->warning--;
            if (this->pattern == 6 && this->warning < 32) {
                const int flight = 32 - this->warning;
                this->enemy = this->rushStart + (((this->aim - this->rushStart) * flight) >> 5);
                this->enemyY = ((flight * this->warning) >> 1) + ((this->launchY * this->warning) >> 5);
            }
            if (this->warning) return;
            this->active = 7;
            if (this->pattern == 8) {
                this->shots = 2;
                this->bolt = this->aim - (this->span() >> 1);
                this->second = this->aim + (this->span() >> 1);
                this->boltDir = 1;
            }
            if (this->pattern == 3) {
                this->shots = this->mode == Trial::Abyss || this->phase >= 3 ? 2 : 1;
                this->bolt = this->enemy;
                this->boltDir = this->face;
                this->second = this->face == 1 ? 784 : 16;
            }
        }
        if (this->active) {
            const int delta = (this->x - this->enemy) * this->face;
            if (this->active == 7 && this->pattern == 6) {
                if (this->abs(this->x - this->aim) <= (this->span() >> 1) && this->y < 42) this->contact(1);
            } else if (this->active == 7 && this->pattern == 7) {
                const int gap = this->abs(this->x - this->aim);
                if (gap * 2 <= this->span() || this->abs(gap - 120) * 2 <= this->span()) this->contact(1);
            } else if (this->active == 7 && this->pattern != 3 && this->pattern != 2 && this->pattern != 8) {
                if (this->duel() && this->signature == 5 && this->pattern == 4) {
                    this->frostX = this->aim;
                    this->frost = 24 + this->phase * 7;
                }
                if (this->twin() && this->pattern == 5) {
                    this->followUp = 24;
                    this->echoX = 800 - this->aim;
                }
                const int hit = this->pattern == 4 ? this->abs(this->x - this->aim) <= 58
                    : this->pattern == 5 ? this->abs(this->x - this->aim) <= 42 || (!this->twin() && this->abs(this->x - (800 - this->aim)) <= 42)
                    : delta >= -12 && delta <= this->span();
                if (hit && this->y < (this->pattern == 1 || this->pattern >= 4 ? 42 : 70)) this->contact(this->pattern == 1 || this->pattern == 4);
            }
            if (this->pattern == 2) {
                if (!this->rushHit && delta >= -12 && delta <= 69 && this->y < 70) {
                    this->rushHit = 1;
                    this->contact(0);
                }
                this->enemy = this->clamp(this->enemy + this->face * 23, 48, 752);
            }
            if (!--this->active) {
                this->rest = 54 - this->phase * 4 - this->level * 4;
                if (this->duel()) this->rest = this->clamp(this->rest - this->level * this->phase * 2, 24, 54);
                if (this->duel() && this->signature == 2) this->feint = 14;
                if (this->duel() && this->technique == 7) this->enemy = 800 - this->enemy;
                if (this->mode == Trial::Echo) {
                    this->ap = 3;
                    this->decision = 240;
                }
                if (this->mode == Trial::Echo && this->reserve && this->hp) {
                    this->veil = 0;
                    this->ally = 1 - this->ally;
                    const int health = this->hp;
                    this->hp = this->reserve;
                    this->reserve = health;
                }
            }
            return;
        }
        if (this->rest) {
            this->rest--;
            if (this->signature == 8 && this->pattern != 6) {
                const int altitude = this->duel() ? 32 + this->phase * 12 : 42;
                this->enemyY = this->clamp(this->enemyY + (this->rest > 18 ? -5 : 6), 0, altitude);
            }
            if (this->feint) {
                this->feint--;
                this->enemy = this->clamp(this->enemy - this->face * 6, 48, 752);
            }
            return;
        }
        if (this->mode == Trial::Echo && this->decision) this->decision--;
        if (this->signature == 8 && this->enemyY && !this->rest) this->enemyY = this->clamp(this->enemyY - 3, 0, 100);
        if (this->veil || this->shots || this->phaseGlow || this->followUp || this->frost || (this->mode == Trial::Echo && this->ap && this->decision)) return;
        const int distance = this->abs(this->x - this->enemy);
        this->face = this->x < this->enemy ? -1 : 1;
        const int melee = this->technique <= 4 || this->mode == Trial::Blade || (this->duel() && this->signature == 2);
        const int reach = this->duel() && this->signature == 2 && this->turn % 3 ? 206 : 99;
        if (melee && distance > reach && this->mode != Trial::Abyss) {
            this->enemy += this->face * (this->technique == 2 ? 5 : 3);
            return;
        }
        if (this->technique == 3 && this->turn % 2) this->enemy = 800 - this->enemy;
        if (this->duel() && this->technique == 7 && this->abs(this->enemy - 400) < 60) this->enemy = 598;
        this->prepare();
    }

    int pose() {
        if (this->result) return this->result == 1 ? 16 : 17;
        if (this->hurt) return 15;
        if (this->attack) return this->attack;
        if (this->dash) return 7;
        if (this->charge) return 20;
        if (this->guard) return this->parry ? 14 : 13;
        if (!this->grounded) return 5;
        if (this->land) return 6;
        if (this->vx) {
            if (!this->clip || this->clip == 4 || (this->clip == 3 && this->elapsed < 4)) return 3;
            return this->abs(this->vx) > 3 ? 2 : 1;
        }
        if (this->clip == 2 || this->clip == 3 || (this->clip == 4 && this->elapsed < 8)) return 4;
        return 0;
    }

    void animate() {
        const int next = this->pose();
        if (this->clip != next) this->elapsed = 0;
        else this->elapsed++;
        this->clip = next;
        if (this->attack && !this->result && !this->hurt) this->elapsed = this->attackAge;
        if (this->clip == 5) this->elapsed = this->hover ? 15 : this->clamp(15 - this->vy, 0, 30);
        if (this->clip == 20 && this->charge) this->elapsed = this->clamp(this->charge, 0, 12);
    }

    int exitReady() {
        if (!this->platforms()) return 1;
        if (this->mode == Trial::Tower) return this->y >= this->height(2) && this->x >= this->shelf(2);
        return this->x >= 734;
    }

    void advance(int mask) {
        if (this->life) return;
        if (!this->clear && !this->exitReady()) return;
        if (!this->clear) this->clear = 1;
        else if ((mask & 128) && this->clear < 35) this->clear = 35;
        if (this->round + 1 == this->rooms) {
            this->score += this->hp * 2;
            this->result = 1;
            return;
        }
        if (++this->clear < 36) return;
        if (this->mode == Trial::Cafe || this->mode == Trial::Nightmare || this->mode == Trial::Stand) {
            if (!(mask & 12)) return;
            this->risk = (mask & 8) ? 1 : 0;
            if (this->risk) this->bonus += 4;
            else this->hp = this->clamp(this->hp + 28, 0, 100);
        } else if (this->mode != Trial::Soul) this->hp = this->clamp(this->hp + 14, 0, 100);
        this->round++;
        if (this->mode == Trial::Soul || this->mode == Trial::Tower) this->checkpoint = this->round;
        this->room();
    }

    void step(int mask) {
        this->event = 0;
        if (this->result) {
            if (this->elapsed < 70) this->animate();
            return;
        }
        this->tick++;
        if (this->reveal) this->reveal = mask ? 0 : this->reveal - 1;
        if (this->impact) this->impact--;
        if (this->pauseTicks) {
            this->pending |= mask & 3564;
            this->pauseTicks--;
            return;
        }
        mask |= this->pending;
        this->pending = 0;
        this->age++;
        if (this->rebound) this->rebound--;
        if (this->phaseGlow && !this->active && !this->warning) this->phaseGlow--;
        if (this->land) this->land--;
        if (this->hurt) this->hurt--;
        if (this->immune) this->immune--;
        if (this->parry) this->parry--;
        if (this->counter) this->counter--;
        if (this->chainWait) this->chainWait--;
        if (this->shock) this->shock--;
        if (this->dash) this->dash--;
        if (this->dashWait) this->dashWait--;
        if (this->veil) this->veil--;
        if (this->veilWait) this->veilWait--;
        if (this->stamina < 100 && !this->dash && !this->guard && !this->attack && this->tick % 2 == 0) this->stamina++;
        if (!this->clear) {
            this->move(mask);
            if (this->mode == Trial::Timed && this->y < 25 && (this->abs(this->x - 295) <= 30 || this->abs(this->x - 516) <= 30)) {
                this->contact(1);
                if (this->hurt == 17) {
                    this->x = 176;
                    this->vy = 8;
                }
            }
            this->actions(mask);
            this->strike();
            this->fight();
        }
        if (!this->hp && this->mode == Trial::Echo && this->reserve) {
            this->veil = 0;
            this->hp = this->reserve;
            this->reserve = 0;
            this->ally = 1 - this->ally;
        }
        if (!this->hp || this->tick >= (this->mode == Trial::Timed ? 1800 : 10800 * this->rooms)) this->result = -1;
        else this->advance(mask);
        this->animate();
    }
};
