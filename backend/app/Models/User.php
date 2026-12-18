<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    public const ROLE_ADMIN = 'admin';
    public const ROLE_MANAGER = 'manager';
    public const ROLE_STAFF = 'staff';
    public const ROLE_CUSTOMER = 'customer';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'phone',
        'customer_code',
        'password',
        'mobile_access_code_hash',
        'mobile_access_code_hint',
        'mobile_access_code_updated_at',
        'role',
        'status',
        'google_id',
        'auth_provider',
        'avatar',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'mobile_access_code_hash',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'mobile_access_code_updated_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function isAdmin(): bool
    {
        return $this->role === self::ROLE_ADMIN;
    }

    public function isManager(): bool
    {
        return $this->role === self::ROLE_MANAGER;
    }

    public function isStaff(): bool
    {
        return $this->role === self::ROLE_STAFF;
    }

    public function isCustomer(): bool
    {
        return $this->role === self::ROLE_CUSTOMER;
    }

    /**
     * Check if user has any of the specified roles.
     * Supports a string, comma-separated string, or array of strings.
     *
     * @param string|array $roles
     * @return bool
     */
    public function hasRole(string|array $roles): bool
    {
        if (is_string($roles)) {
            $roles = array_map('trim', explode(',', $roles));
        }

        $flatRoles = [];
        array_walk_recursive($roles, function ($val) use (&$flatRoles) {
            if (is_string($val)) {
                foreach (explode(',', $val) as $r) {
                    $flatRoles[] = trim($r);
                }
            } else {
                $flatRoles[] = $val;
            }
        });

        // Admin has access to administrative and managerial resources
        if ($this->isAdmin() && (in_array(self::ROLE_ADMIN, $flatRoles, true) || in_array(self::ROLE_MANAGER, $flatRoles, true) || in_array(self::ROLE_STAFF, $flatRoles, true))) {
            return true;
        }

        return in_array($this->role, $flatRoles, true);
    }

    /**
     * Alias for hasRole with array parameters.
     *
     * @param array $roles
     * @return bool
     */
    public function hasAnyRole(array $roles): bool
    {
        return $this->hasRole($roles);
    }

    public function orders()
    {
        return $this->hasMany(Order::class, 'customer_id');
    }

    public function addresses()
    {
        return $this->hasMany(Address::class);
    }

    public function customerNotes()
    {
        return $this->hasMany(CustomerNote::class);
    }
}
