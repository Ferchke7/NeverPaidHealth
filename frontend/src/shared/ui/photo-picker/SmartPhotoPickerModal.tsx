import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Camera, Image as ImageIcon, RefreshCw, Check, AlertCircle, Sparkles } from 'lucide-react';
import { Button } from '../button.tsx';
import { Modal } from '../modal.tsx';
import { useTranslation } from '../../lib/i18n/i18n.ts';

export interface CompressedPhoto {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

interface SmartPhotoPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPhotoSelected: (photo: CompressedPhoto) => void;
  title?: string;
  subtitle?: string;
}

export const SmartPhotoPickerModal: React.FC<SmartPhotoPickerModalProps> = ({
  isOpen,
  onClose,
  onPhotoSelected,
  title,
  subtitle,
}) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'options' | 'camera' | 'preview'>('options');
  const [capturedPhoto, setCapturedPhoto] = useState<CompressedPhoto | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    stopStream();
    setMode('options');
    setCapturedPhoto(null);
    setCameraError(null);
    onClose();
  }, [stopStream, onClose]);

  const startCamera = useCallback(
    async (facing: 'user' | 'environment') => {
      stopStream();
      setCameraError(null);
      setMode('camera');

      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera not supported');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facing,
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      } catch (err: unknown) {
        console.warn('In-app camera stream failed:', err);
        setCameraError(t('photoPicker.cameraError'));
        setMode('options');
      }
    },
    [stopStream, t]
  );

  const toggleFacingMode = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    void startCamera(nextFacing);
  };

  const captureSnapshot = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');

    const MAX_DIM = 1024;
    let w = video.videoWidth || 640;
    let h = video.videoHeight || 480;

    if (w > h && w > MAX_DIM) {
      h = Math.round((h * MAX_DIM) / w);
      w = MAX_DIM;
    } else if (h > MAX_DIM) {
      w = Math.round((w * MAX_DIM) / h);
      h = MAX_DIM;
    }

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const base64 = dataUrl.split(',')[1];

    stopStream();
    setCapturedPhoto({
      dataUrl,
      base64,
      mimeType: 'image/jpeg',
    });
    setMode('preview');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 1024;
        let w = img.width;
        let h = img.height;

        if (w > h && w > MAX_DIM) {
          h = Math.round((h * MAX_DIM) / w);
          w = MAX_DIM;
        } else if (h > MAX_DIM) {
          w = Math.round((w * MAX_DIM) / h);
          h = MAX_DIM;
        }

        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = dataUrl.split(',')[1];

        setCapturedPhoto({
          dataUrl,
          base64,
          mimeType: 'image/jpeg',
        });
        setMode('preview');
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleConfirmPhoto = () => {
    if (capturedPhoto) {
      onPhotoSelected(capturedPhoto);
      handleClose();
    }
  };

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      size="md"
      title={title || t('photoPicker.title')}
      subtitle={subtitle || t('photoPicker.subtitle')}
    >
      {/* Keep fileInputRef unconditionally mounted across all modes so Gallery works from Camera view too */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="space-y-4">
        {cameraError && (
          <div className="p-3 bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 rounded-[12px] text-xs text-[var(--status-err)] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{cameraError}</span>
          </div>
        )}

        {/* 1. Mode: Options Selection */}
        {mode === 'options' && (
          <div className="space-y-2.5 py-1">
            <button
              type="button"
              onClick={() => void startCamera('environment')}
              className="w-full min-h-[48px] p-4 rounded-[14px] bg-[var(--bg-well)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] transition-colors flex items-center gap-3.5 text-left group cursor-pointer"
            >
              <div className="w-11 h-11 rounded-[12px] bg-[var(--accent-muted)] border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors flex items-center gap-1.5">
                  <span>{t('photoPicker.camera')}</span>
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                </div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {t('photoPicker.cameraDesc')}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[48px] p-4 rounded-[14px] bg-[var(--bg-well)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-3.5 text-left group cursor-pointer"
            >
              <div className="w-11 h-11 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                  {t('photoPicker.gallery')}
                </div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {t('photoPicker.galleryDesc')}
                </div>
              </div>
            </button>
          </div>
        )}

        {/* 2. Mode: Live In-App Camera Viewfinder */}
        {mode === 'camera' && (
          <div className="flex flex-col items-center">
            <div className="relative w-full aspect-square sm:aspect-[4/3] bg-black rounded-[14px] overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  facingMode === 'user' ? '-scale-x-100' : ''
                }`}
              />

              <button
                type="button"
                onClick={toggleFacingMode}
                className="absolute top-3 right-3 w-11 h-11 rounded-full bg-[var(--bg-elevated)]/90 text-[var(--text-primary)] border border-[var(--border-subtle)] flex items-center justify-center cursor-pointer shadow-md"
                title={t('photoPicker.switchCamera')}
                aria-label={t('photoPicker.switchCamera')}
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-around w-full mt-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  stopStream();
                  setMode('options');
                }}
              >
                {t('common.cancel')}
              </Button>

              <button
                type="button"
                onClick={captureSnapshot}
                className="w-16 h-16 rounded-full bg-[var(--bg-surface)] border-2 border-[var(--border-strong)] p-1 active:scale-95 transition-transform flex items-center justify-center cursor-pointer shadow-md"
                aria-label={t('photoPicker.camera')}
              >
                <div className="w-12 h-12 rounded-full bg-[var(--cta-bg)] text-[var(--cta-fg)] flex items-center justify-center">
                  <Camera className="w-5 h-5" />
                </div>
              </button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  stopStream();
                  fileInputRef.current?.click();
                }}
              >
                {t('photoPicker.galleryBtn')}
              </Button>
            </div>
          </div>
        )}

        {/* 3. Mode: Photo Preview & Confirm */}
        {mode === 'preview' && capturedPhoto && (
          <div className="flex flex-col items-center space-y-3">
            <div className="w-full aspect-square sm:aspect-[4/3] bg-[var(--bg-well)] rounded-[14px] overflow-hidden border border-[var(--border-subtle)] relative">
              <img
                src={capturedPhoto.dataUrl}
                alt={t('photoPicker.title')}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex items-center gap-2.5 w-full pt-1">
              <Button
                type="button"
                variant="outline"
                size="md"
                className="flex-1"
                onClick={() => setMode('options')}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('photoPicker.retake')}</span>
              </Button>

              <Button
                type="button"
                variant="primary"
                size="md"
                className="flex-1"
                onClick={handleConfirmPhoto}
              >
                <Check className="w-4 h-4" />
                <span>{t('photoPicker.usePhoto')}</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
