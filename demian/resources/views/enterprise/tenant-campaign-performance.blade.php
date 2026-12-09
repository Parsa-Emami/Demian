<!doctype html>
<html lang="{{ $report['locale'] }}" dir="{{ $report['locale']==='fa'?'rtl':'ltr' }}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Demian · Campaign Performance</title></head>
<body><main>
@php($fa=$report['locale']==='fa')
<h1>{{ $fa?'عملکرد کمپین پاداش':'Campaign performance' }}</h1>
<p>{{ $fa?'داده آزمایشی رسید کوپن؛ تغییر مشاهده‌شده اثبات اثر کمپین یا ROI نیست.':'Fixture coupon receipts only; observed change is not causal uplift or ROI.' }}</p>
<p>{{ $report['timezone'] }} · {{ $report['status'] }}</p>
<p>{{ $report['previous_window']['from_utc'] }} — {{ $report['previous_window']['until_exclusive_utc'] }} / {{ $report['current_window']['from_utc'] }} — {{ $report['current_window']['until_exclusive_utc'] }}</p>
@foreach($report['currencies']??[] as $row)
<section><h2>{{ $row['currency'] }}</h2>
<table><caption>{{ $fa?'مقایسه دوره‌ها':'Period comparison' }}</caption>
<thead><tr><th scope="col">Metric</th><th scope="col">Previous</th><th scope="col">Current</th><th scope="col">Mature previous</th><th scope="col">Mature current</th></tr></thead>
<tbody>@foreach(array_keys($row['current']) as $field)<tr><th scope="row">{{ $field }}</th>@foreach(['previous','current','mature_previous','mature_current'] as $period)<td>{{ $row[$period][$field]??'—' }}</td>@endforeach</tr>@endforeach</tbody></table>
<p>{{ $fa?'تغییر ارزش خالص رسیدهای کمپین‌های کامل':'Mature net receipt change' }}: {{ $row['comparison']['mature_net_receipt_change_minor']??'—' }} ({{ $row['comparison']['mature_net_receipt_change_percent']??'—' }}%)</p>
</section>
@endforeach
<h2>{{ $fa?'شاخص‌های فاقد شواهد کافی':'Unavailable metrics' }}</h2><dl>@foreach($report['unavailable'] as $name=>$value)<dt>{{ $name }}</dt><dd>—</dd>@endforeach</dl>
<p>{{ $fa?'مبالغ در کوچک‌ترین واحد ارز؛ خط تیره صفر نیست.':'Amounts in currency minor units; dash is not zero.' }}</p>
</main></body></html>
