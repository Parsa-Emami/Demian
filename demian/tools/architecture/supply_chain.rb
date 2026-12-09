# frozen_string_literal: true
# DEA-56: fail-closed static supply-chain policy; no third-party Ruby gems.
require 'json'
require 'yaml'
require 'digest'
require 'uri'
require 'pathname'
require 'fileutils'
require 'base64'

module SupplyChain
  ACTIONS = {
    'actions/attest-build-provenance' => '977bb373ede98d70efdf65b84cb5f73e068dcc2a',
    'actions/checkout' => '11d5960a326750d5838078e36cf38b85af677262',
    'actions/setup-node' => '49933ea5288caeca8642d1e84afbd3f7d6820020',
    'shivammathur/setup-php' => 'eb7c497e18156a6bbabfef1d3a82760b9eda3962',
    'actions/upload-artifact' => 'ea165f8d65b6e75b540449e92b4886f43607fa02',
    'actions/download-artifact' => 'd3f86a106a0bac45b974a628896c90dbdf5c8093',
    'actions/setup-python' => 'a26af69be951a213d495a4c3e4e4022e16d87065',
    'actions/configure-pages' => '983d7736d9b0ae728b81ab479565c72886d7745b',
    'actions/upload-pages-artifact' => '7b1f4a764d45c48632c6b24a0339c27f5614fb0b',
    'actions/deploy-pages' => 'd6db90164ac5ed86f2b6aed7e0febac5b3c0c03e'
  }.freeze
  module_function

  def require_policy(condition, message)
    raise ArgumentError, message unless condition
  end

  def trusted_url(value, host)
    uri = URI.parse(value.to_s)
    uri.scheme == 'https' && uri.host == host && uri.userinfo.nil? && uri.port == 443 && uri.fragment.nil?
  rescue URI::InvalidURIError
    false
  end

  def npm_packages(lock)
    require_policy(lock['lockfileVersion'] == 3 && lock['packages'].is_a?(Hash), 'npm lockfile v3 required')
    entries = lock.fetch('packages').reject { |name, _| name.empty? }
    require_policy(!entries.empty?, 'npm lock has no packages')
    entries.each do |name, pkg|
      integrity = pkg['integrity'].to_s
      valid_hash = begin
        integrity.start_with?('sha512-') && Base64.strict_decode64(integrity.delete_prefix('sha512-')).bytesize == 64
      rescue ArgumentError
        false
      end
      require_policy(!pkg['link'] && trusted_url(pkg['resolved'], 'registry.npmjs.org') && valid_hash, "Untrusted npm lock entry: #{name}")
      require_policy(!pkg['hasInstallScript'] || %w[node_modules/fsevents node_modules/playwright/node_modules/fsevents].include?(name), "Unreviewed npm lifecycle script: #{name}")
    end
    entries.length
  end

  def composer_packages(lock)
    packages = lock.fetch('packages') + lock.fetch('packages-dev')
    require_policy(!packages.empty?, 'Composer lock has no packages')
    packages.each do |pkg|
      name = pkg.fetch('name')
      dist = pkg.fetch('dist', {})
      ref = dist['reference'].to_s
      url = dist['url'].to_s
      require_policy(trusted_url(url, 'api.github.com') && ref.match?(/\A[0-9a-f]{40}\z/) && url.end_with?("/#{ref}"), "Untrusted Composer distribution: #{name}")
      require_policy(pkg['type'] != 'composer-plugin', "Unreviewed Composer plugin: #{name}")
    end
    packages.length
  end

  def permissions(value, label, deploy: false, attest: false)
    require_policy(value.is_a?(Hash), "Explicit permissions required: #{label}")
    value.each do |scope, mode|
      require_policy(%w[read none].include?(mode) || ((deploy && %w[pages id-token].include?(scope) || attest && %w[attestations id-token].include?(scope)) && mode == 'write'), "Excess permission: #{label}/#{scope}")
    end
  end

  def workflow(content, filename, known)
    doc = YAML.safe_load(content, aliases: false)
    require_policy(doc.is_a?(Hash), "Invalid workflow: #{filename}")
    events = doc['on'] || doc[true]
    events = events.keys if events.is_a?(Hash)
    require_policy(!Array(events).include?('pull_request_target'), "Privileged PR trigger: #{filename}")
    permissions(doc['permissions'], filename)
    doc.fetch('jobs').each do |job_name, job|
      label = "#{filename}/#{job_name}"
      deploy = %w[deploy-demian-pages.yml deploy-demian-fast-practice.yml].include?(filename) && job_name == 'deploy'
      attest = filename == 'cpanel-api-deploy.yml' && job_name == 'attest' && job['if'] == "github.ref == 'refs/heads/main' && github.event_name == 'workflow_dispatch'"
      permissions(job['permissions'], label, deploy: deploy, attest: attest) if job.key?('permissions')
      require_policy(!job['runs-on'].to_s.include?('self-hosted'), "Self-hosted job not allowed: #{label}")
      refs = [job] + Array(job['steps'])
      refs.each do |entry|
        next unless entry.key?('uses')
        action = entry['uses'].to_s
        if action.start_with?('./.github/workflows/')
          require_policy(entry.equal?(job) && known.include?(action.delete_prefix('./.github/workflows/')), "Unknown local workflow: #{label}")
        else
          name, sha = action.split('@', 2)
          require_policy(ACTIONS.key?(name) && ACTIONS[name] == sha, "Unapproved action revision: #{label}")
          require_policy(attest, "Attestation action outside approved job: #{label}") if name == 'actions/attest-build-provenance'
          if name == 'actions/checkout'
            require_policy(entry.fetch('with', {})['persist-credentials'] == false, "Checkout token persisted: #{label}")
          end
        end
      end
    end
  end

  def report(root)
    workflows = Dir.glob(File.join(root, '.github/workflows/*.{yml,yaml}')).sort
    require_policy(!workflows.empty?, 'No workflows found')
    known = workflows.map { |p| File.basename(p) }
    workflows.each { |p| workflow(File.read(p), File.basename(p), known) }
    npm = File.join(root, 'demian/package-lock.json')
    composer = File.join(root, 'demian/composer.lock')
    inputs = workflows + [npm, composer, File.join(root, 'demian/package.json'), File.join(root, 'demian/composer.json')]
    counts = { 'npm' => npm_packages(JSON.parse(File.read(npm))), 'composer' => composer_packages(JSON.parse(File.read(composer))) }
    hashes = inputs.sort.to_h { |p| [Pathname.new(p).relative_path_from(Pathname.new(root)).to_s, Digest::SHA256.file(p).hexdigest] }
    { 'schema' => 'demian.dea56.input-integrity.v1', 'source_commit' => ENV.fetch('GITHUB_SHA', 'local'),
      'workflow_count' => workflows.length, 'dependency_counts' => counts, 'inputs' => hashes,
      'input_digest' => Digest::SHA256.hexdigest(JSON.generate(hashes)),
      'provenance_type' => 'unsigned-input-inventory-not-attestation' }
  end
end

if $PROGRAM_NAME == __FILE__
  begin
    root = File.expand_path('../../..', __dir__)
    output = ARGV.fetch(0)
    result = SupplyChain.report(root)
    FileUtils.mkdir_p(File.dirname(output))
    File.write(output, JSON.pretty_generate(result) + "\n")
    puts "DEA-56 policy passed: #{result['workflow_count']} workflows; #{result['dependency_counts']}"
  rescue ArgumentError, KeyError, Psych::Exception, JSON::ParserError, SystemCallError => e
    warn "DEA-56 policy rejected: #{e.message}"
    exit 1
  end
end
