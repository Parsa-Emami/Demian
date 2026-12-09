<!doctype html>
<html lang="{{ $report['locale'] }}" dir="{{ $report['locale']==='fa'?'rtl':'ltr' }}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Demian · Customer Value</title></head>
<body><main>
@php($fa=$report['locale']==='fa')
<h1>{{ $fa?'ارزش مشاهده‌شده مشتری':'Observed customer value' }}</h1>
<p>{{ $fa?'رسید آزمایشی کوپن؛ به معنی پرداخت واقعی، درآمد کامل، سود یا ارزش طول عمر نیست.':'Fixture coupon receipts only; not actual payments, total revenue, profit or lifetime value.' }}</p>
<p>{{ $report['timezone'] }} · {{ $report['from_utc'] }} — {{ $report['until_exclusive_utc'] }} · {{ $report['status'] }}</p>
@if($report['currencies']!==null)
@foreach($report['currencies'] as $row)
<section><h2>{{ $row['currency'] }}</h2><dl>
@foreach(['redeeming_members','receipt_count','gross_receipt_minor','coupon_discount_minor','net_receipt_minor','average_net_order_minor','observed_net_value_per_redeemer_minor','receipts_per_redeemer','repeat_rate_percent'] as $field)
<dt>{{ $field }}</dt><dd>{{ $row[$field]??'—' }}</dd>
@endforeach
</dl>
@if($row['segments']!==null)<table><caption>{{ $fa?'گروه‌های رسید':'Receipt segments' }}</caption><thead><tr><th>Segment</th><th>Members</th><th>Net minor units</th></tr></thead><tbody>@foreach($row['segments'] as $name=>$segment)<tr><th scope="row">{{ $name }}</th><td>{{ $segment['members'] }}</td><td>{{ $segment['net_minor'] }}</td></tr>@endforeach</tbody></table>@endif
</section>
@endforeach
@endif
<h2>{{ $fa?'شاخص‌های فاقد شواهد کافی':'Unavailable metrics' }}</h2>
<dl>@foreach($report['unavailable'] as $name=>$value)<dt>{{ $name }}</dt><dd>—</dd>@endforeach</dl>
<p>{{ $fa?'مبالغ بر حسب کوچک‌ترین واحد هر ارز؛ خط تیره به معنی صفر نیست.':'Amounts in each currency’s minor units; dash is not zero.' }}</p>
</main></body></html>
