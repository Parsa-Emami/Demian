<?php
declare(strict_types=1);
namespace Domain\Tenancy\Subscription;

enum SubscriptionState: string
{
    case Trial='trial';
    case Active='active';
    case Grace='grace';
    case Suspended='suspended';
    case Cancelled='cancelled';
}
