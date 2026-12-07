<!doctype html>
<html lang="{{ $summary['settings']['locale'] }}" dir="{{ $summary['settings']['locale'] === 'fa' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $summary['tenant']['name'] }} — {{ $summary['settings']['locale'] === 'fa' ? 'مدیریت سازمان' : 'Organization administration' }}</title>
</head>
<body>
<main>
    <h1>{{ $summary['tenant']['name'] }}</h1>
    <p>{{ $summary['settings']['locale'] === 'fa' ? 'داشبورد داخلی مالک سازمان' : 'Internal organization owner dashboard' }}</p>
    <dl>
        <dt>{{ $summary['settings']['locale'] === 'fa' ? 'وضعیت' : 'Status' }}</dt><dd>{{ $summary['tenant']['state'] }}</dd>
        <dt>{{ $summary['settings']['locale'] === 'fa' ? 'منطقه زمانی' : 'Timezone' }}</dt><dd>{{ $summary['settings']['timezone'] }}</dd>
        <dt>{{ $summary['settings']['locale'] === 'fa' ? 'شعب فعال' : 'Active branches' }}</dt><dd>{{ $summary['analytics']['branches']['active'] }}</dd>
        <dt>{{ $summary['settings']['locale'] === 'fa' ? 'عضویت‌های فعال' : 'Active memberships' }}</dt><dd>{{ $summary['analytics']['memberships']['active'] }}</dd>
        <dt>{{ $summary['settings']['locale'] === 'fa' ? 'گزارش‌های کامل' : 'Completed reports' }}</dt><dd>{{ $summary['analytics']['reports']['completed'] }}</dd>
        <dt>{{ $summary['settings']['locale'] === 'fa' ? 'اشتراک و پرداخت' : 'Subscription and billing' }}</dt><dd>{{ $summary['settings']['locale'] === 'fa' ? 'هنوز در دسترس نیست' : 'Not available' }}</dd>
    </dl>
</main>
</body>
</html>
