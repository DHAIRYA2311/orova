<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MediaAsset extends Model
{
    protected $fillable = [
        'asset_key',
        'mime_type',
        'file_size',
        'content_b64',
    ];

    protected $hidden = [
        'content_b64',
    ];
}
