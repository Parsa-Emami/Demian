# frozen_string_literal: true
require_relative 'supply_chain'

def rejects(label)
  begin
    yield
  rescue ArgumentError, KeyError, Psych::Exception
    puts "PASS: #{label}"
    return
  end
  raise "Expected rejection: #{label}"
end

sha = SupplyChain::ACTIONS.fetch('actions/checkout')
good = <<~YAML
  name: fixture
  on: pull_request
  permissions:
    contents: read
  jobs:
    verify:
      runs-on: ubuntu-24.04
      steps:
        - uses: actions/checkout@#{sha}
          with:
            persist-credentials: false
YAML
SupplyChain.workflow(good, 'fixture.yml', ['fixture.yml'])
rejects('mutable action') { SupplyChain.workflow(good.sub(sha, 'v4'), 'fixture.yml', []) }
rejects('unapproved revision') { SupplyChain.workflow(good.sub(sha, 'a' * 40), 'fixture.yml', []) }
rejects('persisted credentials') { SupplyChain.workflow(good.sub('false', 'true'), 'fixture.yml', []) }
rejects('write permission') { SupplyChain.workflow(good.sub('contents: read', 'contents: write'), 'fixture.yml', []) }
rejects('privileged PR trigger') { SupplyChain.workflow(good.sub('pull_request', 'pull_request_target'), 'fixture.yml', []) }
rejects('self-hosted runner') { SupplyChain.workflow(good.sub('ubuntu-24.04', 'self-hosted'), 'fixture.yml', []) }
integrity = "sha512-#{Base64.strict_encode64('a' * 64)}"
npm = { 'lockfileVersion' => 3, 'packages' => { 'node_modules/example' => { 'resolved' => 'https://registry.npmjs.org/example/-/example-1.0.0.tgz', 'integrity' => integrity } } }
raise 'valid npm fixture failed' unless SupplyChain.npm_packages(npm) == 1
rejects('npm host spoofing') { SupplyChain.npm_packages(JSON.parse(JSON.generate(npm).sub('registry.npmjs.org', 'registry.npmjs.org.evil.test'))) }
rejects('npm missing integrity') { SupplyChain.npm_packages(JSON.parse(JSON.generate(npm).sub(integrity, ''))) }
rejects('npm lifecycle script') { npm['packages']['node_modules/example']['hasInstallScript'] = true; SupplyChain.npm_packages(npm) }
ref = 'b' * 40
composer = { 'packages' => [{ 'name' => 'vendor/example', 'dist' => { 'url' => "https://api.github.com/repos/vendor/example/zipball/#{ref}", 'reference' => ref } }], 'packages-dev' => [] }
raise 'valid Composer fixture failed' unless SupplyChain.composer_packages(composer) == 1
rejects('Composer revision mismatch') { SupplyChain.composer_packages(JSON.parse(JSON.generate(composer).sub(ref, 'c' * 40))) }
rejects('Composer plugin') { composer['packages'][0]['type'] = 'composer-plugin'; SupplyChain.composer_packages(composer) }
rejects('attestation permissions outside release signer') { SupplyChain.permissions({'attestations' => 'write'}, 'fixture') }
SupplyChain.permissions({'attestations' => 'write', 'id-token' => 'write'}, 'approved signer', attest: true)
rejects('signer cannot write contents') { SupplyChain.permissions({'contents' => 'write'}, 'signer', attest: true) }
puts 'DEA-56 regression fixtures passed'
