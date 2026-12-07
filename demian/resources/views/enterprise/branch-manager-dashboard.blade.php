<!doctype html>
<html lang="{{ $summary['locale'] }}" dir="{{ $summary['locale'] === 'fa' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $summary['branch']['name'] }} — {{ $summary['locale'] === 'fa' ? 'مدیر شعبه' : 'Branch manager' }}</title>
</head>
<body>
<main>
    <h1>{{ $summary['branch']['name'] }}</h1>
    <p>{{ $summary['locale'] === 'fa' ? 'داشبورد مدیر شعبه' : 'Branch manager dashboard' }}</p>
    <dl>
        <dt>{{ $summary['locale'] === 'fa' ? 'وضعیت' : 'Status' }}</dt><dd>{{ $summary['branch']['state'] }}</dd>
        <dt>{{ $summary['locale'] === 'fa' ? 'عضویت صندوق‌داران فعال' : 'Active cashier memberships' }}</dt><dd>{{ $summary['analytics']['cashiers']['active'] }}</dd>
        <dt>{{ $summary['locale'] === 'fa' ? 'عضویت‌های صندوق‌داری در انتظار' : 'Invited cashier memberships' }}</dt><dd>{{ $summary['analytics']['cashiers']['invited'] }}</dd>
        <dt>{{ $summary['locale'] === 'fa' ? 'کل عضویت‌های صندوق‌داری' : 'Total cashier memberships' }}</dt><dd>{{ $summary['analytics']['total'] }}</dd>
    </dl>
    <p>{{ $summary['locale'] === 'fa' ? 'اطلاعات سایر شعب، پرداخت و مدیریت سازمان در دسترس نیست.' : 'Other branches, billing and organization administration are unavailable.' }}</p>
</main>
</body>
</html>
