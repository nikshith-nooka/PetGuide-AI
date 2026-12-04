import React, { useState, useRef, useCallback, useEffect } from 'react';
import { PetAnalysisDetails, Prediction } from '../types';
import { petProfile } from '../lib/offline';
import { UploadIcon, CameraIcon, CloseIcon, RefreshIcon } from './icons/ActionIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { classifyImage, toDataUrl } from '../lib/imageModel';
import { addFeedback } from '../lib/store';
import { BREEDS, breedById } from '../data/breeds';
import { PET_LIBRARY_DATA } from './pet-library-data';
import { BreedModelToggle, useBreedModel } from './BreedModelToggle';

interface PetAnalyzerProps {
  onAnalysisComplete: (details: PetAnalysisDetails) => void;
  onBack: () => void;
}

// Every option is either an Oxford breed id (model class) or a Pet Library name.
const breedNames = new Set(BREEDS.map(b => b.name));
const OPTIONS = [
  ...BREEDS.map(b => ({ value: b.id, label: b.name, group: b.species === 'dog' ? 'Dogs' : 'Cats' })),
  ...PET_LIBRARY_DATA.filter(p => !breedNames.has(p.name)).map(p => ({ value: p.name, label: p.name, group: p.category })),
].sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
const GROUPS = [...new Set(OPTIONS.map(o => o.group))];

const petImages = ['/media/collage-dog.jpg', '/media/collage-cat.jpg', '/media/collage-parrot.jpg', '/media/collage-rabbit.jpg'];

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
  const [manual, setManual] = useState(false);
  const [manualChoice, setManualChoice] = useState('');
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
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageFile]);

  const closeCamera = useCallback(() => setIsCameraOpen(false), []);

  useEffect(() => {
    if (!isCameraOpen) return;
    const startStream = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera not supported on this device.');
        closeCamera();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play().catch(err => console.error('Video play failed:', err));
          };
        }
      } catch (err) {
        console.error(`Error accessing ${facingMode} camera:`, err);
        if (facingMode === 'environment') setFacingMode('user');
        else {
          setError('Could not access camera. Please ensure permissions are granted and try again.');
          closeCamera();
        }
      }
    };
    startStream();
    const video = videoRef.current;
    return () => {
      (video?.srcObject as MediaStream | null)?.getTracks().forEach(track => track.stop());
    };
  }, [isCameraOpen, facingMode, closeCamera]);

  const handleClear = useCallback(() => {
    setImageFile(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleFileSelect = (file: File | null | undefined) => {
    if (!file) return;
    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|gif|webp|bmp)$/i.test(file.name);
    if (isImage) setImageFile(file);
    else setError('Please select a valid image file (e.g., JPEG, PNG, GIF, WebP).');
  };

  const stop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    stop(e);
    dragCounter.current++;
    if (e.dataTransfer.items?.length) setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    stop(e);
    dragCounter.current--;
    if (dragCounter.current === 0) setIsDragging(false);
  };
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
      setError('The on-device breed model could not run on this image. Try another photo, or pick the breed manually.');
    } finally {
      setIsLoading(false);
      setProgress(null);
    }
  };

  // The user's choice completes the profile and, when it follows a photo prediction, is stored as a label.
  const choose = async (choice: string) => {
    if (result && imageFile) {
      const ok = await addFeedback({ task: 'breed', label: choice, predicted: result.predictions[0].label, confidence: result.predictions[0].prob, image: await toDataUrl(imageFile) });
      if (!ok) console.warn('Feedback not saved; see the error above.');
    }
    onAnalysisComplete(petProfile(choice));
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

  const manualPicker = (
    <div className="w-full space-y-3">
      <label htmlFor="manual-breed" className="block text-sm text-slate-200">Choose your pet's breed or species</label>
      <select
        id="manual-breed"
        value={manualChoice}
        onChange={e => setManualChoice(e.target.value)}
        className="w-full px-3 py-3 rounded-xl bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400"
      >
        <option value="">Select…</option>
        {GROUPS.map(g => (
          <optgroup key={g} label={g}>
            {OPTIONS.filter(o => o.group === g).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </optgroup>
        ))}
      </select>
      <button
        onClick={() => choose(manualChoice)}
        disabled={!manualChoice}
        className="w-full py-3 px-6 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-400/50 disabled:cursor-not-allowed transition-colors"
      >
        Continue
      </button>
    </div>
  );

  return (
    <div
      className="light-scope w-full h-screen flex flex-col text-white overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={stop}
      onDrop={handleDrop}
    >
      {/* Collage Background */}
      <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 -z-10">
        {petImages.map((src, i) => (
          <div key={i} className="overflow-hidden">
            <img src={src} alt={`Pet background ${i + 1}`} className="w-full h-full object-cover" style={{ animation: `zoom-in-out 20s infinite alternate`, animationDelay: `${i * -5}s` }} />
          </div>
        ))}
      </div>
      <div className="absolute inset-0 bg-black/70 -z-10"></div>

      <header className="w-full p-4 z-20 flex justify-between items-center shrink-0">
        <h1 className="text-xl font-bold text-shadow-lg">Create Your Pet's Profile</h1>
        <button onClick={onBack} className="p-2 rounded-full bg-black/30 hover:bg-black/50 transition-colors" aria-label="Back to Welcome">
          <CloseIcon className="w-6 h-6" />
        </button>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center p-4 z-10">
        <div className="w-full max-w-md mx-auto my-auto flex flex-col items-center justify-center gap-6 bg-white/10 backdrop-blur-lg rounded-3xl p-6 border border-white/20 shadow-2xl">
          {manual ? (
            <>
              {manualPicker}
              <button onClick={() => setManual(false)} className="text-sm text-slate-300 hover:text-white">Back to photo</button>
            </>
          ) : (
            <>
              <label
                htmlFor={!imageFile && !isLoading ? 'pet-analyzer-upload' : ''}
                className={`w-full ${result ? 'aspect-video' : 'aspect-square'} rounded-2xl bg-white/5 border-2 border-dashed overflow-hidden flex items-center justify-center shadow-lg relative transition-all duration-300 ${!imageFile && !isLoading ? 'cursor-pointer' : 'cursor-default'} ${isDragging ? 'bg-white/20 scale-105 border-indigo-400' : 'border-white/20'}`}
              >
                {previewUrl ? (
                  <img src={previewUrl} alt="Pet preview" className="object-cover w-full h-full animate-fade-in" />
                ) : (
                  <div className="relative z-10 flex flex-col items-center p-6 text-center pointer-events-none">
                    <UploadIcon className={`w-10 h-10 mb-4 transition-transform duration-300 ${isDragging ? 'scale-110 text-indigo-300' : 'text-white'}`} />
                    <p className="text-xl font-bold text-white text-shadow">Drag & Drop a Photo</p>
                    <p className="text-slate-300 text-shadow-sm">or <span className="text-indigo-300 font-semibold">click to browse</span></p>
                    <p className="text-xs text-slate-400 mt-3">Runs on your device. Recognises 37 cat and dog breeds.</p>
                  </div>
                )}
              </label>

              {error && (
                <div className="w-full text-center bg-red-500/20 border border-red-500/30 text-red-200 text-sm px-4 py-2 rounded-lg">{error}</div>
              )}

              {result ? (
                <div className="w-full space-y-3 animate-fade-in">
                  {result.unsure ? (
                    <p className="text-sm bg-amber-500/20 border border-amber-400/30 text-amber-100 rounded-lg px-3 py-2">
                      Not sure. This doesn't look clearly like one of the 37 cat/dog breeds I know (best guess only {Math.round(result.predictions[0].prob * 100)}%).
                      It may be a mixed breed or another kind of pet. Pick from the closest matches below, or choose manually.
                    </p>
                  ) : (
                    <p className="text-sm text-slate-200">Is this right? Tap the correct breed (it helps improve the model).</p>
                  )}
                  {result.predictions.slice(0, 3).map((p, i) => (
                    <button
                      key={p.label}
                      onClick={() => choose(p.label)}
                      className={`w-full text-left rounded-xl px-4 py-3 border transition-colors ${i === 0 && !result.unsure ? 'bg-indigo-600/80 border-indigo-300 hover:bg-indigo-500' : 'bg-white/10 border-white/20 hover:bg-white/20'}`}
                    >
                      <div className="flex justify-between font-semibold">
                        <span>{i === 0 && !result.unsure ? '✓ ' : ''}{labelOf(p.label)}</span>
                        <span>{Math.round(p.prob * 100)}%</span>
                      </div>
                      <div className="mt-2 h-1.5 bg-white/20 rounded-full overflow-hidden">
                        <div className="h-full bg-white" style={{ width: `${Math.round(p.prob * 100)}%` }} />
                      </div>
                    </button>
                  ))}
                  <button onClick={() => setManual(true)} className="w-full text-sm font-medium text-indigo-200 hover:text-white py-1">
                    None of these - pick manually
                  </button>
                  <p className="text-xs text-slate-400 text-center">Inference took {Math.round(result.ms)} ms on this device.</p>
                  <button onClick={handleClear} className="w-full text-sm text-slate-300 hover:text-white">Use a different photo</button>
                </div>
              ) : (
                <div className="w-full flex flex-col gap-3 pt-2">
                  {imageFile ? (
                    <>
                      <button
                        onClick={handleAnalyze}
                        disabled={isLoading}
                        className="w-full py-4 px-6 rounded-xl text-lg font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-400/50 disabled:cursor-not-allowed transition-all duration-300 flex items-center justify-center gap-3 shadow-lg hover:shadow-indigo-500/50"
                      >
                        {isLoading ? <div className="w-6 h-6 border-2 border-white/50 border-t-white rounded-full animate-spin" /> : <SparklesIcon className="w-6 h-6" />}
                        <span>{!isLoading ? 'Analyze Pet' : progress !== null && progress < 1 ? `Downloading model ${Math.round(progress * 100)}%` : 'Analyzing...'}</span>
                      </button>
                      {isLoading && progress !== null && progress < 1 && (
                        <div className="h-1.5 rounded-full bg-white/20 overflow-hidden" role="progressbar" aria-label="Model download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                          <div className="h-full bg-indigo-400 transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
                        </div>
                      )}
                      <BreedModelToggle model={breedModel} dark disabled={isLoading} />
                      <button onClick={handleClear} disabled={isLoading} className="w-full text-sm font-medium text-slate-300 hover:text-white transition-colors py-2">
                        Use a different photo
                      </button>
                    </>
                  ) : (
                    <div className="w-full flex items-center gap-3">
                      <label htmlFor={isLoading ? '' : 'pet-analyzer-upload'} className="w-full py-3 px-4 rounded-xl font-semibold bg-white/10 hover:bg-white/20 border border-white/20 transition-all duration-300 flex items-center justify-center gap-2 shadow-md cursor-pointer">
                        <UploadIcon className="w-5 h-5" />
                        Upload Photo
                      </label>
                      <div className="text-slate-400 text-sm font-bold">OR</div>
                      <button onClick={() => { setError(null); setIsCameraOpen(true); }} disabled={isLoading} className="w-full py-3 px-4 rounded-xl font-semibold bg-white/10 hover:bg-white/20 border border-white/20 transition-all duration-300 flex items-center justify-center gap-2 shadow-md">
                        <CameraIcon className="w-5 h-5" />
                        Use Camera
                      </button>
                    </div>
                  )}
                  <button onClick={() => setManual(true)} className="w-full text-sm text-slate-300 hover:text-white">
                    No photo? Rabbit, bird or other pet? Choose manually
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {isCameraOpen && (
        <div className="absolute inset-0 bg-black z-40 flex flex-col items-center justify-center animate-fade-in">
          <video ref={videoRef} muted autoPlay playsInline className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`} />
          <div className="absolute top-4 right-4 z-50">
            <button onClick={closeCamera} className="p-2 rounded-full bg-black/50 hover:bg-black/70 transition-colors" aria-label="Close camera">
              <CloseIcon className="w-6 h-6" />
            </button>
          </div>
          <div className="absolute bottom-10 w-full px-10 flex items-center justify-between z-50">
            <div className="w-16 h-16" />
            <button onClick={handleCapture} className="p-2 rounded-full bg-white/20 backdrop-blur-sm" aria-label="Capture photo">
              <div className="p-4 rounded-full bg-white hover:bg-slate-200 transition-colors">
                <CameraIcon className="w-8 h-8 text-slate-900" />
              </div>
            </button>
            <button onClick={() => setFacingMode(p => (p === 'user' ? 'environment' : 'user'))} className="p-4 rounded-full bg-black/50 hover:bg-black/70 transition-colors flex items-center justify-center w-16 h-16" aria-label="Switch camera">
              <RefreshIcon className="w-7 h-7 text-white" />
            </button>
          </div>
        </div>
      )}

      <input id="pet-analyzer-upload" type="file" ref={fileInputRef} onChange={e => handleFileSelect(e.target.files?.[0])} accept="image/*" className="hidden" />
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
