<!doctype html>
<html lang="{{ $report['locale'] }}" dir="{{ $report['locale']==='fa'?'rtl':'ltr' }}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Demian · Cohort Analytics</title></head>
<body><main>
@php($fa=$report['locale']==='fa')
<h1>{{ $fa?'تحلیل گروه‌های بازیکنان':'Cohort analytics' }}</h1>
<p>{{ $fa?'فقط داده‌های آزمایشی مشاهده‌شده؛ پوشش پیوسته تأیید نشده است.':'Observed fixture data only; continuous coverage is unverified.' }}</p>
<p>{{ $report['period'] }} · {{ $report['basis'] }} · {{ $report['game'] }} · {{ $report['timezone'] }} · {{ $report['status'] }}</p>
<p>{{ $report['from_utc'] }} — {{ $report['until_exclusive_utc'] }}</p>
@if($report['matrix']!==null)
<table><caption>{{ $fa?'ماتریس بازگشت دقیق در روزهای هدف':'Exact-day retention matrix' }}</caption>
<thead><tr><th scope="col">{{ $fa?'بازه محلی':'Local period' }}</th><th scope="col">{{ $fa?'اعضا':'Members' }}</th>@foreach(['d1','d7','d14','d30'] as $h)<th scope="col">{{ strtoupper($h) }}</th>@endforeach</tr></thead>
<tbody>@foreach($report['matrix'] as $row)<tr><th scope="row">{{ $row['from_local'] }} — {{ $row['until_exclusive_local'] }} ({{ $fa?'انتها غیرشامل':'exclusive' }}) @if($row['partial_period'])*@endif</th><td>{{ $row['members']??'—' }}</td>
@foreach($row['retention'] as $cell)
<td>@if($cell['status']==='observed')<meter min="0" max="100" value="{{ $cell['percent'] }}" aria-label="{{ $cell['percent'] }}%"></meter> {{ $cell['percent'] }}% ({{ $cell['returned'] }}/{{ $cell['eligible'] }})@elseif($cell['status']==='immature'){{ $fa?'هنوز کامل نشده':'Immature' }}@else—@endif</td>
@endforeach</tr>@endforeach</tbody></table>
@endif
<p>{{ $fa?'خط تیره به معنی پنهان‌شده یا ناکافی است، نه صفر. ستاره نشان‌دهنده بازه تقویمی ناقص است.':'Dash means suppressed or unavailable, not zero. Asterisk denotes a clipped calendar period.' }}</p>
</main></body></html>
