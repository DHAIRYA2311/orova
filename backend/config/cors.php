<?php

$configuredOrigins = array_values(array_filter(array_map(
    'trim',
    explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))
)));

$frontendUrl = trim((string) env('FRONTEND_URL', 'http://localhost:5173'));

$allowedOrigins = array_values(array_unique(array_filter(array_merge([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    $frontendUrl,
], $configuredOrigins))));

$allowVercelPreviews = filter_var(env('CORS_ALLOW_VERCEL_PREVIEWS', true), FILTER_VALIDATE_BOOLEAN);

return [

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => $allowedOrigins,

    'allowed_origins_patterns' => $allowVercelPreviews
        ? ['#^https://.*\.vercel\.app$#']
        : [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 86400,

    'supports_credentials' => true,

];
