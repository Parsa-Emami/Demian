<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Demian · SaaS Revenue Evidence</title></head><body><main>
<h1>SaaS revenue evidence</h1>
<p>Fixture usage ledger and invoice evidence, not payment settlement or recognized recurring revenue.</p>
<p>{{ $report['status'] }} · UTC · {{ $report['current_window']['from_utc'] }} — {{ $report['current_window']['until_exclusive_utc'] }} (exclusive)</p>
@if($report['metrics']!==null)
@if($report['metrics']['account_states']!==null)<h2>Current account states</h2><dl>@foreach($report['metrics']['account_states'] as $name=>$count)<dt>{{ $name }}</dt><dd>{{ $count }}</dd>@endforeach</dl>@endif
@foreach($report['metrics']['currencies'] as $row)
<section><h2>{{ $row['currency'] }}</h2><dl>@foreach(['active_priced_accounts','contracted_monthly_equivalent_minor','contracted_annualized_plan_minor','contracted_monthly_equivalent_per_priced_account_minor'] as $field)<dt>{{ $field }}</dt><dd>{{ $row[$field]??'—' }}</dd>@endforeach</dl>
<table><caption>Posted usage and finalized documents (separate views)</caption><thead><tr><th scope="col">Metric</th><th scope="col">Previous</th><th scope="col">Current</th></tr></thead><tbody>@foreach($row['current'] as $field=>$value)<tr><th scope="row">{{ $field }}</th><td>{{ $row['previous'][$field]??'—' }}</td><td>{{ $value??'—' }}</td></tr>@endforeach</tbody></table>
<p>Net posted usage change: {{ $row['comparison']['net_posted_usage_change_minor']??'—' }} ({{ $row['comparison']['net_posted_usage_change_percent']??'—' }}%)</p></section>
@endforeach
@endif
<h2>Unavailable metrics</h2><dl>@foreach($report['unavailable'] as $name=>$value)<dt>{{ $name }}</dt><dd>—</dd>@endforeach</dl>
<p>Amounts are in each currency's minor units. Dash means unavailable or suppressed, not zero. No recurring revenue, growth or churn certification.</p>
</main></body></html>
