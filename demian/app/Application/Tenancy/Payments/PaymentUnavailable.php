<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Payments;

final class PaymentUnavailable extends \RuntimeException
{
    public function __construct(){parent::__construct('Payment outcome unavailable.');}
}
