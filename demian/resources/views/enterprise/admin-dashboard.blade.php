<!doctype html>
<html lang="{{ $summary['locale'] }}" dir="{{ $summary['locale'] === 'fa' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $summary['tenant']['name'] }} — {{ $summary['locale'] === 'fa' ? 'مدیر سازمان' : 'Organization admin' }}</title>
</head>
<body>
<main>
    <h1>{{ $summary['tenant']['name'] }}</h1>
    <p>{{ $summary['locale'] === 'fa' ? 'داشبورد مدیر سازمان' : 'Organization admin dashboard' }}</p>
    <dl>
        <dt>{{ $summary['locale'] === 'fa' ? 'شعب فعال' : 'Active branches' }}</dt><dd>{{ $summary['analytics']['branches']['active'] }}</dd>
        <dt>{{ $summary['locale'] === 'fa' ? 'کارکنان عملیاتی فعال' : 'Active subordinate memberships' }}</dt><dd>{{ $summary['analytics']['subordinates']['active'] }}</dd>
        <dt>{{ $summary['locale'] === 'fa' ? 'گزارش‌های کامل' : 'Completed reports' }}</dt><dd>{{ $summary['analytics']['reports']['completed'] }}</dd>
    </dl>
    <p>{{ $summary['locale'] === 'fa' ? 'مالکیت، تنظیمات مالک و پرداخت در این سطح قابل مدیریت نیست.' : 'Ownership, owner settings and billing are not available at this access level.' }}</p>
</main>
</body>
</html>
