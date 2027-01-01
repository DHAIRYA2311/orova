FROM php:8.3-apache

# System dependencies & PHP extensions required by Laravel + ImageOptimizationService (GD WebP) + DomPDF
RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    unzip \
    python3 \
    python3-pypdf \
    libpng-dev \
    libjpeg62-turbo-dev \
    libwebp-dev \
    libfreetype6-dev \
    libzip-dev \
    libpq-dev \
    libonig-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j$(nproc) gd pdo_mysql pdo_pgsql mbstring zip bcmath opcache \
    && a2enmod rewrite headers deflate expires \
    && rm -rf /var/lib/apt/lists/*

# Serve Laravel public directory via Apache
ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
RUN sed -ri -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf \
    && sed -ri -e 's!/var/www/!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf

# Allow .htaccess, gzip JSON/assets, and tune PHP OPcache for fast production execution
RUN printf '<Directory /var/www/html/public>\n    AllowOverride All\n    Require all granted\n</Directory>\n<IfModule mod_deflate.c>\n    AddOutputFilterByType DEFLATE application/json text/plain text/html text/css application/javascript image/svg+xml\n</IfModule>\n' > /etc/apache2/conf-available/laravel.conf \
    && a2enconf laravel \
    && printf 'opcache.enable=1\nopcache.memory_consumption=128\nopcache.interned_strings_buffer=16\nopcache.max_accelerated_files=20000\nopcache.validate_timestamps=0\nrealpath_cache_size=4096K\nrealpath_cache_ttl=600\n' > /usr/local/etc/php/conf.d/opcache-prod.ini

WORKDIR /var/www/html

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY . .

RUN composer install --no-dev --optimize-autoloader --no-interaction --prefer-dist \
    && mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs storage/app/public \
    && chown -R www-data:www-data storage bootstrap/cache \
    && chmod -R 775 storage bootstrap/cache

# Render dynamically injects $PORT; sync Apache Listen port, link storage, cache config, run migrations, fix permissions & start
CMD sh -c ' \
  sed -i "s/Listen 80/Listen ${PORT:-8080}/" /etc/apache2/ports.conf && \
  sed -i "s/:80>/:${PORT:-8080}>/" /etc/apache2/sites-available/000-default.conf && \
  mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs storage/app/public && \
  php artisan storage:link --force || true && \
  php artisan migrate --force && \
  php artisan config:cache && \
  php artisan route:cache && \
  php artisan view:cache && \
  chown -R www-data:www-data storage bootstrap/cache && \
  chmod -R 775 storage bootstrap/cache && \
  su -s /bin/sh www-data -c "php artisan schedule:work >> storage/logs/schedule.log 2>&1 &" && \
  apache2-foreground \
'
