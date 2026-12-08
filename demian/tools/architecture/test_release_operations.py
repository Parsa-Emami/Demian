"""Disposable filesystem and subprocess regression for real cPanel rollback.
Never uses a real network, real database, or real hosting credential.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[2]
GUARD=ROOT/'ops/cpanel/migration_history_guard.php'
ROLLBACK=ROOT/'ops/cpanel/rollback.sh'
OLD='a'*40
NEW='b'*40
FIRST='2026_01_01_000000_create_fixture.php'
SECOND='2026_01_02_000000_expand_fixture.php'

class ReleaseOperationsTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='demian-dea69-')
        self.addCleanup(self.temp.cleanup)
        self.home=Path(self.temp.name).resolve()
        self.root=self.home/'staging'
        self.shared=self.root/'shared'
        self.shared.mkdir(parents=True)
        (self.shared/'.env').write_text('APP_ENV=staging\n')
        self.sentinel=self.shared/'database-fixture'
        self.sentinel.write_bytes(b'committed synthetic transaction\n')
        self.releases={}
        for sha in (OLD,NEW):
            p=self.root/'releases'/sha
            self.releases[sha]=p
            for d in ('database/migrations','ops/cpanel','vendor'):
                (p/d).mkdir(parents=True,exist_ok=True)
            (p/'.mobile11-release').write_text(sha+'\n')
            (p/'artisan').write_text('<?php exit(99);')
            (p/'vendor/autoload.php').write_text('<?php')
            # Stub only the host/environment check, never the history guard or
            # rollback logic. The real preflight has its separate CI suite.
            (p/'ops/cpanel/host_preflight.php').write_text('<?php exit($argc===4?0:1);')
            (p/'database/migrations'/FIRST).write_text('<?php // common migration\n')
        (self.releases[NEW]/'database/migrations'/SECOND).write_text('<?php // expansion\n')
        self.current=self.root/'current'
        self.current.symlink_to(self.releases[NEW],target_is_directory=True)
        self.bin=self.home/'bin'; self.bin.mkdir()
        curl=self.bin/'curl'
        curl.write_text("""#!/bin/sh
set -eu
[ "$#" -gt 0 ] || exit 99
sha="$(basename "$(readlink -f "$TEST_CURRENT")")"
[ "$TEST_HEALTH" = healthy ] || exit 22
printf '{"status":"ok","release":"%s"}' "$sha"
""")
        curl.chmod(0o700)
        self.php=shutil.which('php')
        self.assertIsNotNone(self.php)
        self.env={**os.environ,'HOME':str(self.home),'PATH':str(self.bin)+':'+os.environ['PATH'],'TEST_CURRENT':str(self.current),'TEST_HEALTH':'healthy'}

    def guard(self,mode,previous=OLD,candidate=NEW):
        return subprocess.run([self.php,str(GUARD),mode,str(self.releases[previous]),str(self.releases[candidate])],capture_output=True,text=True,timeout=10)
    def rollback(self,target=OLD,expected=NEW,ack='ROLLBACK_CODE_ONLY_DB_COMPATIBLE',health='healthy'):
        return subprocess.run(['bash',str(ROLLBACK),str(self.root),target,'https://api-staging.example.test',self.php,ack,expected],env={**self.env,'TEST_HEALTH':health},capture_output=True,text=True,timeout=20)
    def unchanged(self,sha=NEW):
        self.assertEqual(self.current.resolve(),self.releases[sha])
        self.assertEqual(self.sentinel.read_bytes(),b'committed synthetic transaction\n')
    def test_append_only_expansion(self):
        result=self.guard('deploy')
        self.assertEqual(result.returncode,0,result.stderr)
        report=json.loads(result.stdout)
        self.assertEqual(report['added'],[SECOND])
        self.assertFalse(report['database_schema_verified'])
        self.assertFalse(report['production_authorized'])
    def test_historical_edit_denied(self):
        (self.releases[NEW]/'database/migrations'/FIRST).write_text('<?php // edited\n')
        self.assertNotEqual(self.guard('deploy').returncode,0)
        self.assertNotEqual(self.rollback().returncode,0)
        self.unchanged()
    def test_removal_denied(self):
        self.assertNotEqual(self.guard('deploy',NEW,OLD).returncode,0)
    def test_divergent_histories_denied(self):
        (self.releases[OLD]/'database/migrations'/'2026_01_03_000000_other.php').write_text('<?php')
        self.assertNotEqual(self.guard('rollback',NEW,OLD).returncode,0)
        self.assertNotEqual(self.rollback().returncode,0)
        self.unchanged()
    def test_symlink_migration_denied(self):
        (self.releases[OLD]/'database/migrations'/FIRST).unlink()
        (self.releases[OLD]/'database/migrations'/FIRST).symlink_to(self.releases[NEW]/'database/migrations'/FIRST)
        self.assertNotEqual(self.guard('rollback',NEW,OLD).returncode,0)
    def test_successful_code_rollback_and_forward(self):
        r=self.rollback()
        self.assertEqual(r.returncode,0,r.stderr)
        self.unchanged(OLD)
        self.assertIn('migrations=unchanged',(self.shared/'rollback-journal.log').read_text())
        r=self.rollback(NEW,OLD)
        self.assertEqual(r.returncode,0,r.stderr)
        self.unchanged()
    def test_unhealthy_target_restores_previous(self):
        r=self.rollback(health='unhealthy')
        self.assertNotEqual(r.returncode,0)
        self.unchanged()
        self.assertEqual((self.shared/'rollback-journal.log').read_text(),'')
    def test_stale_expected_source_denied(self):
        self.assertNotEqual(self.rollback(expected='c'*40).returncode,0)
        self.unchanged()
    def test_missing_acknowledgement_denied(self):
        self.assertNotEqual(self.rollback(ack='').returncode,0)
        self.unchanged()
    def test_invalid_prior_marker_denied(self):
        (self.releases[NEW]/'.mobile11-release').write_text('bad')
        self.assertNotEqual(self.rollback().returncode,0)
        self.unchanged()
    def test_linked_journal_denied(self):
        (self.shared/'rollback-journal.log').symlink_to(self.sentinel)
        self.assertNotEqual(self.rollback().returncode,0)
        self.unchanged()

if __name__=='__main__': unittest.main()
