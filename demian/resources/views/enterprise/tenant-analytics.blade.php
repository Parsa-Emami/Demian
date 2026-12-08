<!doctype html>
<html lang="{{ $report['locale'] }}" dir="{{ $report['locale']==='fa'?'rtl':'ltr' }}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Demian · Analytics</title></head>
<body><main>
@php($fa=$report['locale']==='fa')
<h1>{{ $fa?'تحلیل سازمان':'Tenant analytics' }}</h1>
<p>{{ $fa?'محیط آزمایشی؛ داده‌ها درآمد واقعی کافه نیستند.':'Laboratory data; not actual cafe revenue.' }}</p>
<p>{{ $report['scope'] }} · {{ $report['timezone'] }} · {{ $report['from_utc'] }} — {{ $report['until_exclusive_utc'] }}</p>
@if($report['engagement']!==null)
<h2>{{ $fa?'مشارکت بازیکنان':'Engagement' }}</h2>
<dl><dt>{{ $fa?'دور تأییدشده':'Verified runs' }}</dt><dd>{{ $report['engagement']['verified_runs'] }}</dd><dt>{{ $fa?'بازیکن فعال':'Active players' }}</dt><dd>{{ $report['engagement']['active_players'] }}</dd></dl>
<table><thead><tr><th>Game</th><th>Runs</th><th>Players</th></tr></thead><tbody>@foreach($report['engagement']['games'] as $game)<tr><td>{{ $game['game_id'] }}</td><td>{{ $game['verified_runs'] }}</td><td>{{ $game['active_players'] }}</td></tr>@endforeach</tbody></table>
@else
<p>{{ $fa?'انتساب مشارکت به شعبه در دسترس نیست.':'Branch engagement attribution unavailable.' }}</p>
@endif
<h2>{{ $fa?'مسابقات':'Competitions' }}</h2><p>{{ $report['competitions']['native_sealed'] }} · {{ $report['competitions']['winner_records'] }}</p>
<h2>{{ $fa?'کوپن‌های صادرشده':'Issued coupons' }}</h2>
<table><thead><tr><th>Currency</th><th>Issued</th><th>Minor units</th></tr></thead><tbody>@foreach($report['coupons'] as $row)<tr><td>{{ $row['currency'] }}</td><td>{{ $row['issued'] }}</td><td>{{ $row['issued_minor'] }}</td></tr>@endforeach</tbody></table>
<h2>{{ $fa?'رسیدهای کوپن':'Coupon receipts' }}</h2>
<table><thead><tr><th>Currency</th><th>Receipts</th><th>Gross minor</th><th>Discount minor</th><th>Net minor</th></tr></thead><tbody>@foreach($report['receipts'] as $row)<tr><td>{{ $row['currency'] }}</td><td>{{ $row['receipts'] }}</td><td>{{ $row['gross_minor'] }}</td><td>{{ $row['discount_minor'] }}</td><td>{{ $row['net_minor'] }}</td></tr>@endforeach</tbody></table>
</main></body></html>
