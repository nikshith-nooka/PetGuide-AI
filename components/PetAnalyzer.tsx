// Breed from a photo, embedded in onboarding. The model runs on this device; the owner always picks the answer,
// and that pick is saved as a label for the Data and models screen.
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { PetAnalysisDetails, Prediction } from '../types';
import { petProfile } from '../lib/offline';
import { UploadIcon, CameraIcon, CloseIcon, RefreshIcon } from './icons/ActionIcons';
import { classifyImage, loadModel } from '../lib/imageModel';
import { ModelNotice } from './Offline';
import { isSaved } from '../lib/modelCache';
import { toDataUrl } from '../lib/photo';
import { addFeedback } from '../lib/store';
import { breedById } from '../data/breeds';
import { BreedModelToggle, useBreedModel } from './BreedModelToggle';
import { Button } from './ui';

interface PetAnalyzerProps {
  /** The owner's choice, plus the photo so it can become the profile picture. */
  onAnalysisComplete: (details: PetAnalysisDetails, photo: File | null) => void;
  /** Leave the photo flow (back to the breed list). */
  onBack: () => void;
}

const labelOf = (id: string) => breedById(id)?.name ?? id;

export const PetAnalyzer: React.FC<PetAnalyzerProps> = ({ onAnalysisComplete, onBack }) => {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [result, setResult] = useState<{ predictions: Prediction[]; unsure: boolean; ms: number } | null>(null);
  const breedModel = useBreedModel();
  const [progress, setProgress] = useState<number | null>(null); // model download, 0..1

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);

  useEffect(() => {
    let objectUrl: string | null = null;
    if (imageFile) {
      objectUrl = URL.createObjectURL(imageFile);
      setPreviewUrl(objectUrl);
      setError(null);
      setResult(null);
    } else {
      setPreviewUrl(null);
    }
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [imageFile]);

  const closeCamera = useCallback(() => setIsCameraOpen(false), []);

  useEffect(() => {
    if (!isCameraOpen) return;
    const startStream = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('This browser can\'t use the camera. Upload a photo instead.');
        closeCamera();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => { videoRef.current?.play().catch(err => console.error('Video play failed:', err)); };
        }
      } catch (err) {
        if (facingMode === 'environment') setFacingMode('user');
        else {
          console.error('Camera unavailable:', err);
          setError('The camera isn\'t available. Allow camera access in the browser, or upload a photo instead.');
          closeCamera();
        }
      }
    };
    startStream();
    const video = videoRef.current;
    return () => { (video?.srcObject as MediaStream | null)?.getTracks().forEach(track => track.stop()); };
  }, [isCameraOpen, facingMode, closeCamera]);

  const handleClear = useCallback(() => {
    setImageFile(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleFileSelect = (file: File | null | undefined) => {
    if (!file) return; // picker cancelled: keep whatever was there
    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|gif|webp|bmp)$/i.test(file.name);
    if (isImage) {
      setImageFile(file);
      loadModel(breedModel.task).catch(() => {}); // start the download while the owner looks at the photo; errors surface on Analyse
    } else setError('That file isn\'t a photo. Choose a JPEG, PNG, GIF or WebP image.');
  };

  const stop = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };
  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => { stop(e); dragCounter.current++; if (e.dataTransfer.items?.length) setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => { stop(e); dragCounter.current--; if (dragCounter.current === 0) setIsDragging(false); };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    stop(e);
    setIsDragging(false);
    dragCounter.current = 0;
    if (e.dataTransfer.files?.length) handleFileSelect(e.dataTransfer.files[0]);
  };

  const handleAnalyze = async () => {
    if (!imageFile) return;
    setIsLoading(true);
    setError(null);
    try {
      setResult(await classifyImage(breedModel.task, imageFile, setProgress));
    } catch (err) {
      console.error('Breed model failed:', err);
      setError(await isSaved(breedModel.task) ? 'PetGuide couldn\'t read this photo. Try another one, or choose the breed from the list.' : 'Breed recognition needs a one-time download, and PetGuide couldn\'t reach the internet. Choose the breed from the list for now.');
    } finally {
      setIsLoading(false);
      setProgress(null);
    }
  };

  const choose = async (choice: string) => {
    if (result && imageFile) {
      const ok = await addFeedback({ task: 'breed', label: choice, predicted: result.predictions[0].label, confidence: result.predictions[0].prob, image: await toDataUrl(imageFile) });
      if (!ok) console.warn('Feedback not saved; see the error above.');
    }
    onAnalysisComplete(petProfile(choice), imageFile);
  };

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (context) {
      if (facingMode === 'user') {
        context.scale(-1, 1);
        context.drawImage(video, -video.videoWidth, 0, video.videoWidth, video.videoHeight);
      } else {
        context.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
      }
    }
    closeCamera();
    canvas.toBlob(blob => blob && handleFileSelect(new File([blob], 'capture.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.95);
  };

  return (
    <div className="space-y-4" onDragEnter={handleDragEnter} onDragLeave={handleDragLeave} onDragOver={stop} onDrop={handleDrop}>
      <label htmlFor={!imageFile && !isLoading ? 'pet-analyzer-upload' : undefined}
        className={`relative w-full ${result ? 'aspect-video' : 'aspect-[4/3]'} rounded-2xl overflow-hidden grid place-items-center border-2 border-dashed transition-colors ${!imageFile && !isLoading ? 'cursor-pointer hover:border-brand-400 hover:bg-brand-50' : ''} ${isDragging ? 'border-brand-500 bg-brand-50' : 'border-slate-300 bg-raised'}`}>
        {previewUrl ? (
          <>
            <img src={previewUrl} alt="Your pet's photo" className="absolute inset-0 w-full h-full object-cover animate-fade-in" />
            {isLoading && <span className="scan-sweep absolute inset-0" aria-hidden="true" />}
          </>
        ) : (
          <span className="flex flex-col items-center p-6 text-center pointer-events-none">
            <span className="w-12 h-12 rounded-full bg-surface text-brand-600 grid place-items-center"><UploadIcon className="w-6 h-6" /></span>
            <span className="mt-3 font-semibold text-slate-900">Drop a photo here, or tap to choose one</span>
            <span className="mt-1 text-sm text-slate-600">A clear, side-on photo works best. It stays on this device.</span>
          </span>
        )}
      </label>

      {error && <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{error}</p>}

      {result ? (
        <div className="space-y-2 animate-fade-in">
          <p className="text-sm text-slate-700">
            {result.unsure
              ? `We're not sure. This doesn't clearly look like one of the 37 cat and dog breeds we know (best guess ${Math.round(result.predictions[0].prob * 100)}%). It may be a mix or another kind of pet. Pick the closest match, or choose from the list.`
              : 'Is this right? Tap the breed that fits. Your answer helps the model learn.'}
          </p>
          {result.predictions.slice(0, 3).map((p, i) => {
            const top = i === 0 && !result.unsure;
            return (
              <button key={p.label} onClick={() => choose(p.label)}
                className={`press w-full text-left rounded-2xl px-4 py-3 border ${top ? 'border-brand-400 bg-brand-50' : 'border-slate-200 bg-surface hover:border-slate-300'}`}>
                <span className="flex justify-between font-semibold text-slate-900">
                  <span>{labelOf(p.label)}</span>
                  <span className="tabular-nums text-slate-600">{Math.round(p.prob * 100)}%</span>
                </span>
                <span className="mt-2 block h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <span className={`block h-full rounded-full ${top ? 'bg-brand-500' : 'bg-slate-400'}`} style={{ width: `${Math.round(p.prob * 100)}%` }} />
                </span>
              </button>
            );
          })}
          <p className="text-xs text-slate-500">Worked out on this device in {Math.round(result.ms)} ms.</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button tone="secondary" onClick={onBack}>None of these</Button>
            <Button tone="ghost" onClick={handleClear}>Use a different photo</Button>
          </div>
        </div>
      ) : imageFile ? (
        <div className="space-y-3">
          <Button onClick={handleAnalyze} disabled={isLoading} className="w-full" aria-busy={isLoading}>
            {isLoading && <span className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin" aria-hidden="true" />}
            {!isLoading ? 'Find the breed' : progress !== null && progress < 1 ? `Downloading the model, ${Math.round(progress * 100)}%` : 'Looking…'}
          </Button>
          {isLoading && progress !== null && progress < 1 && (
            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden" role="progressbar" aria-label="Model download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
              <div className="h-full bg-brand-500 transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
            </div>
          )}
          <ModelNotice task={breedModel.task} progress={progress} />
          <BreedModelToggle model={breedModel} disabled={isLoading} />
          <Button tone="ghost" onClick={handleClear} disabled={isLoading} className="w-full">Use a different photo</Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button tone="secondary" onClick={() => { setError(null); setIsCameraOpen(true); }}><CameraIcon className="w-5 h-5" />Take a photo</Button>
          <Button tone="ghost" onClick={onBack}>Choose from the list instead</Button>
        </div>
      )}

      {isCameraOpen && (
        <div className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center animate-fade-in" role="dialog" aria-modal="true" aria-label="Camera">
          <video ref={videoRef} muted autoPlay playsInline className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`} />
          <button onClick={closeCamera} className="absolute top-4 right-4 w-12 h-12 grid place-items-center rounded-full bg-black/50 hover:bg-black/70 text-white" aria-label="Close camera">
            <CloseIcon className="w-6 h-6" />
          </button>
          <div className="absolute bottom-10 w-full px-10 flex items-center justify-between">
            <span className="w-16 h-16" />
            <button onClick={handleCapture} className="press p-2 rounded-full bg-white/20" aria-label="Take the photo">
              <span className="block p-4 rounded-full bg-white"><CameraIcon className="w-8 h-8 text-slate-900" /></span>
            </button>
            <button onClick={() => setFacingMode(p => (p === 'user' ? 'environment' : 'user'))} className="w-16 h-16 grid place-items-center rounded-full bg-black/50 hover:bg-black/70 text-white" aria-label="Switch camera">
              <RefreshIcon className="w-7 h-7" />
            </button>
          </div>
        </div>
      )}

      <input id="pet-analyzer-upload" type="file" ref={fileInputRef} onChange={e => handleFileSelect(e.target.files?.[0])} accept="image/*" className="sr-only" tabIndex={-1} />
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
