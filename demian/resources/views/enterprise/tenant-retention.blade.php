<!doctype html>
<html lang="{{ $report['locale'] }}" dir="{{ $report['locale']==='fa'?'rtl':'ltr' }}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Demian · Retention</title></head>
<body><main>
@php($fa=$report['locale']==='fa')
<h1>{{ $fa?'تحلیل بازگشت بازیکنان':'Player retention analytics' }}</h1>
<p>{{ $fa?'فقط داده آزمایشی مشاهده‌شده؛ پوشش پیوسته تأیید نشده است.':'Observed fixture data only; continuous coverage is unverified.' }}</p>
<p>{{ $report['timezone'] }} · {{ $report['from_utc'] }} — {{ $report['until_exclusive_utc'] }} · {{ $report['status'] }}</p>
@if($report['metrics']!==null)
<dl>@foreach(['dau','wau','mau','active_players'] as $metric)<dt>{{ strtoupper($metric) }}</dt><dd>{{ $report['metrics'][$metric]??'—' }}</dd>@endforeach</dl>
<table><caption>{{ $fa?'بازگشت مشاهده‌شده':'Observed return' }}</caption><thead><tr><th>Horizon</th><th>Eligible</th><th>Returned</th><th>%</th></tr></thead><tbody>
@foreach($report['metrics']['retention'] as $name=>$row)<tr><th>{{ strtoupper($name) }}</th><td>{{ $row['eligible']??'—' }}</td><td>{{ $row['returned']??'—' }}</td><td>{{ $row['percent']??'—' }}</td></tr>@endforeach
@foreach(['repeat_engagement','returning_engagement','activation_within_7_calendar_days'] as $name)@php($row=$report['metrics'][$name])<tr><th>{{ $name }}</th><td>{{ $row['eligible']??'—' }}</td><td>{{ $row['returned']??'—' }}</td><td>{{ $row['percent']??'—' }}</td></tr>@endforeach
</tbody></table>
<table><caption>{{ $fa?'بازی‌ها':'Games' }}</caption><thead><tr><th>Game</th><th>Active</th><th>D1 %</th><th>D7 %</th><th>D14 %</th><th>D30 %</th></tr></thead><tbody>@foreach($report['metrics']['games'] as $game)<tr><th>{{ $game['game_id'] }}</th><td>{{ $game['active_players'] }}</td>@foreach($game['retention'] as $row)<td>{{ $row['percent']??'—' }}</td>@endforeach</tr>@endforeach</tbody></table>
@endif
<p>{{ $fa?'خط تیره یعنی داده ناکافی یا پنهان‌شده؛ به معنی صفر نیست.':'A dash means unavailable or suppressed, not zero.' }}</p>
</main></body></html>
