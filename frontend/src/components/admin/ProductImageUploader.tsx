import React, { useState, useRef } from 'react';
import { UploadCloud, ImageOff, X, Star, Loader2, Plus } from 'lucide-react';
import axios from '@/lib/axios';
import { normalizeMediaUrl } from '@/lib/media';

interface ProductImageUploaderProps {
  primaryImage?: string;
  galleryImages?: string[];
  onChange: (primary: string, gallery: string[]) => void;
  className?: string;
}

export function ProductImageUploader({
  primaryImage = '',
  galleryImages = [],
  onChange,
  className = '',
}: ProductImageUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  // All current images combined: [primary, ...gallery]
  const allImages = React.useMemo(() => {
    const list: string[] = [];
    if (primaryImage) list.push(primaryImage);
    if (Array.isArray(galleryImages)) {
      galleryImages.forEach(img => {
        if (img && !list.includes(img)) list.push(img);
      });
    }
    return list;
  }, [primaryImage, galleryImages]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError('');
    setIsUploading(true);

    try {
      const formData = new FormData();
      if (files.length === 1) {
        formData.append('image', files[0]);
      } else {
        Array.from(files).forEach((f) => formData.append('images[]', f));
      }

      const res = await axios.post('/api/admin/media/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      let newUrls: string[] = [];
      if (res.data.url) {
        newUrls.push(res.data.url);
      } else if (res.data.images && Array.isArray(res.data.images)) {
        newUrls = res.data.images.map((item: any) => item.url);
      }

      if (newUrls.length > 0) {
        // Clear any prior load-failure markers for newly uploaded URLs
        setFailedUrls((prev) => {
          const next = { ...prev };
          newUrls.forEach((u) => { delete next[u]; });
          return next;
        });
        // If there was no primary image before, first uploaded becomes primary
        const newPrimary = primaryImage || newUrls[0];
        const remainingNew = primaryImage ? newUrls : newUrls.slice(1);
        const existingGallery = Array.isArray(galleryImages) ? galleryImages : [];
        const newGallery = Array.from(new Set([...existingGallery, ...remainingNew]));
        onChange(newPrimary, newGallery);
      }
    } catch (err: any) {
      console.error('Product image upload failed:', err);
      const msg =
        err?.response?.data?.message ||
        'Image upload failed. Please ensure the file is PNG, JPG, or WebP under 10MB.';
      setUploadError(msg);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleSetPrimary = (imgUrl: string) => {
    if (imgUrl === primaryImage) return;
    const oldPrimary = primaryImage;
    const newGallery = allImages.filter(x => x !== imgUrl);
    onChange(imgUrl, newGallery);
  };

  const handleRemoveImage = (imgUrl: string) => {
    const remaining = allImages.filter(x => x !== imgUrl);
    if (imgUrl === primaryImage) {
      const newPrimary = remaining[0] || '';
      const newGallery = remaining.slice(1);
      onChange(newPrimary, newGallery);
    } else {
      const newGallery = remaining.filter(x => x !== primaryImage);
      onChange(primaryImage, newGallery);
    }
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Hidden File Input for Manual Upload */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {/* Compact Drag & Drop Field Area */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`group relative flex items-center justify-between px-4 py-3 rounded-2xl border-2 border-dashed transition-all cursor-pointer ${
          isDragging
            ? 'border-[#EA580C] bg-orange-50/60'
            : 'border-gray-200 hover:border-gray-400 bg-gray-50/40 hover:bg-white'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-[#EA580C] shrink-0 group-hover:scale-105 transition-transform">
            {isUploading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
            ) : (
              <UploadCloud className="w-4 h-4" />
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-800">
              {isUploading ? 'Uploading images...' : 'Drag & drop product images, or browse'}
            </p>
            <p className="text-[10px] text-gray-400">
              Multiple files supported · PNG, JPG, WebP up to 10MB
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          disabled={isUploading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 shadow-2xs transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-gray-500" />
          <span>Upload Files</span>
        </button>
      </div>

      {uploadError && (
        <p className="text-xs text-red-600 font-medium px-1">{uploadError}</p>
      )}

      {/* Preview Thumbnails Row */}
      {allImages.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px] text-gray-400 px-0.5">
            <span>Uploaded Images ({allImages.length})</span>
            <span className="italic">Click star to set as Primary thumbnail</span>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {allImages.map((imgUrl, idx) => {
              const isPrimary = imgUrl === primaryImage;
              return (
                <div
                  key={imgUrl + idx}
                  className={`group/item relative w-20 h-20 rounded-xl overflow-hidden border transition-all shadow-2xs ${
                    isPrimary
                      ? 'border-[#EA580C] ring-2 ring-orange-200'
                      : 'border-gray-200 hover:border-gray-400 bg-gray-50'
                  }`}
                >
                  {failedUrls[imgUrl] ? (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gray-100 text-gray-400 p-1 text-center">
                      <ImageOff className="w-4 h-4 mb-0.5 text-gray-400" />
                      <span className="text-[9px] leading-tight font-medium">Unavailable</span>
                    </div>
                  ) : (
                    <img
                      src={normalizeMediaUrl(imgUrl) || imgUrl}
                      alt={`Product photo ${idx + 1}`}
                      className="w-full h-full object-cover"
                      onError={() => {
                        setFailedUrls((prev) => ({ ...prev, [imgUrl]: true }));
                      }}
                    />
                  )}

                  {/* Primary Badge */}
                  {isPrimary && (
                    <span className="absolute top-1 left-1 bg-[#EA580C] text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs flex items-center gap-0.5">
                      <Star className="w-2.5 h-2.5 fill-white" />
                      <span>Primary</span>
                    </span>
                  )}

                  {/* Overlay on hover */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/item:opacity-100 transition-opacity flex items-center justify-center gap-1.5 p-1">
                    {!isPrimary && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSetPrimary(imgUrl);
                        }}
                        title="Set as Primary"
                        className="p-1 rounded bg-white text-gray-800 hover:text-[#EA580C] hover:bg-orange-50 transition-colors shadow-xs"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveImage(imgUrl);
                      }}
                      title="Remove image"
                      className="p-1 rounded bg-white text-rose-600 hover:bg-rose-50 transition-colors shadow-xs"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
export default ProductImageUploader;
