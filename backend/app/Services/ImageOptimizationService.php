<?php

namespace App\Services;

use App\Models\MediaAsset;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class ImageOptimizationService
{
    /**
     * Store an uploaded image resized & compressed as WebP (with lossless fallback)
     * so storefront and portal thumbnails load up to 20x faster.
     */
    public static function storeOptimized(
        UploadedFile $file,
        string $directory = 'products',
        string $filenamePrefix = '',
        int $maxDimension = 1200,
        int $webpQuality = 84
    ): array {
        $ext = strtolower($file->getClientOriginalExtension() ?: 'png');

        // Keep SVGs & GIFs untouched
        if (in_array($ext, ['svg', 'gif'], true) || !extension_loaded('gd')) {
            $filename = ($filenamePrefix !== '' ? "{$filenamePrefix}_" : '') . time() . '_' . Str::random(8) . ".{$ext}";
            $path = $file->storeAs($directory, $filename, 'public');
            $rawBytes = @file_get_contents($file->getRealPath()) ?: '';
            $mime = $file->getMimeType() ?: ($ext === 'svg' ? 'image/svg+xml' : 'image/gif');
            $assetUrl = $rawBytes !== '' ? self::persistInDatabase($filename, $mime, $rawBytes) : null;
            return [
                'path' => $path,
                'url' => $assetUrl ?: ('/storage/' . $path),
                'size' => $file->getSize(),
            ];
        }

        try {
            $raw = file_get_contents($file->getRealPath());
            if ($raw === false) {
                throw new \RuntimeException('Failed to read uploaded image.');
            }

            $src = @imagecreatefromstring($raw);
            if (!$src) {
                throw new \RuntimeException('Unsupported raster image.');
            }

            // Respect JPEG EXIF orientation when available
            if (in_array($ext, ['jpg', 'jpeg'], true) && function_exists('exif_read_data')) {
                $exif = @exif_read_data($file->getRealPath());
                $orientation = (int) ($exif['Orientation'] ?? 1);
                $src = match ($orientation) {
                    3 => imagerotate($src, 180, 0) ?: $src,
                    6 => imagerotate($src, -90, 0) ?: $src,
                    8 => imagerotate($src, 90, 0) ?: $src,
                    default => $src,
                };
            }

            $width = imagesx($src);
            $height = imagesy($src);

            // Resize proportionally down to $maxDimension if larger
            if ($width > $maxDimension || $height > $maxDimension) {
                $ratio = min($maxDimension / $width, $maxDimension / $height);
                $newW = max(1, (int) round($width * $ratio));
                $newH = max(1, (int) round($height * $ratio));

                $dst = imagecreatetruecolor($newW, $newH);
                imagealphablending($dst, false);
                imagesavealpha($dst, true);
                $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
                imagefilledrectangle($dst, 0, 0, $newW, $newH, $transparent);
                imagecopyresampled($dst, $src, 0, 0, 0, 0, $newW, $newH, $width, $height);
                imagedestroy($src);
                $src = $dst;
            } else {
                imagepalettetotruecolor($src);
                imagealphablending($src, true);
                imagesavealpha($src, true);
            }

            $supportsWebp = function_exists('imagewebp');
            $outExt = $supportsWebp ? 'webp' : ($ext === 'jpg' || $ext === 'jpeg' ? 'jpg' : 'png');
            $filename = ($filenamePrefix !== '' ? "{$filenamePrefix}_" : '') . time() . '_' . Str::random(8) . ".{$outExt}";
            $relativePath = trim($directory, '/') . '/' . $filename;

            ob_start();
            if ($outExt === 'webp') {
                imagewebp($src, null, $webpQuality);
            } elseif ($outExt === 'jpg') {
                imagejpeg($src, null, 85);
            } else {
                imagepng($src, null, 8);
            }
            $binary = ob_get_clean();
            imagedestroy($src);

            if ($binary === false || $binary === '') {
                throw new \RuntimeException('Failed to encode optimized image.');
            }

            Storage::disk('public')->put($relativePath, $binary);
            $mime = match ($outExt) {
                'webp' => 'image/webp',
                'jpg', 'jpeg' => 'image/jpeg',
                default => 'image/png',
            };
            $assetUrl = self::persistInDatabase($filename, $mime, $binary);

            return [
                'path' => $relativePath,
                'url' => $assetUrl ?: ('/storage/' . $relativePath),
                'size' => strlen($binary),
            ];
        } catch (Throwable $e) {
            $filename = ($filenamePrefix !== '' ? "{$filenamePrefix}_" : '') . time() . '_' . Str::random(8) . ".{$ext}";
            $path = $file->storeAs($directory, $filename, 'public');
            $rawBytes = @file_get_contents($file->getRealPath()) ?: '';
            $assetUrl = $rawBytes !== '' ? self::persistInDatabase($filename, $file->getMimeType() ?: 'image/jpeg', $rawBytes) : null;
            return [
                'path' => $path,
                'url' => $assetUrl ?: ('/storage/' . $path),
                'size' => $file->getSize(),
            ];
        }
    }

    /**
     * Save image bytes in media_assets table so uploaded media persists across ephemeral deploys.
     */
    private static function persistInDatabase(string $assetKey, string $mimeType, string $binary): ?string
    {
        try {
            if (!Schema::hasTable('media_assets')) {
                return null;
            }
            MediaAsset::updateOrCreate(
                ['asset_key' => $assetKey],
                [
                    'mime_type' => $mimeType,
                    'file_size' => strlen($binary),
                    'content_b64' => base64_encode($binary),
                ]
            );
            return '/api/media/' . $assetKey;
        } catch (Throwable $e) {
            return null;
        }
    }

    /**
     * Re-compress an existing file on disk in place while keeping its exact filename/extension.
     */
    public static function optimizeExistingFileInPlace(string $absolutePath, int $maxDimension = 1200): ?array
    {
        if (!extension_loaded('gd') || !is_file($absolutePath)) {
            return null;
        }

        $ext = strtolower(pathinfo($absolutePath, PATHINFO_EXTENSION));
        if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp'], true)) {
            return null;
        }

        $beforeBytes = filesize($absolutePath) ?: 0;
        $raw = @file_get_contents($absolutePath);
        if ($raw === false) {
            return null;
        }

        $src = @imagecreatefromstring($raw);
        if (!$src) {
            return null;
        }

        $width = imagesx($src);
        $height = imagesy($src);

        if ($width > $maxDimension || $height > $maxDimension) {
            $ratio = min($maxDimension / $width, $maxDimension / $height);
            $newW = max(1, (int) round($width * $ratio));
            $newH = max(1, (int) round($height * $ratio));

            $dst = imagecreatetruecolor($newW, $newH);
            imagealphablending($dst, false);
            imagesavealpha($dst, true);
            $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
            imagefilledrectangle($dst, 0, 0, $newW, $newH, $transparent);
            imagecopyresampled($dst, $src, 0, 0, 0, 0, $newW, $newH, $width, $height);
            imagedestroy($src);
            $src = $dst;
        } else {
            imagealphablending($src, false);
            imagesavealpha($src, true);
        }

        ob_start();
        if ($ext === 'webp' && function_exists('imagewebp')) {
            imagewebp($src, null, 82);
        } elseif ($ext === 'jpg' || $ext === 'jpeg') {
            imagejpeg($src, null, 84);
        } else {
            imagepng($src, null, 9);
        }
        $binary = ob_get_clean();
        imagedestroy($src);

        if ($binary !== false && strlen($binary) > 0 && strlen($binary) < $beforeBytes) {
            file_put_contents($absolutePath, $binary);
            return [
                'file' => basename($absolutePath),
                'before_kb' => round($beforeBytes / 1024, 1),
                'after_kb' => round(strlen($binary) / 1024, 1),
            ];
        }

        return null;
    }
}
