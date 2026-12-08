<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Payments;

final class PaymentMismatch extends \DomainException
{
    public function __construct(){parent::__construct('Payment response mismatch.');}
}
