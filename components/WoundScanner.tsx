import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet, WoundAnalysisResult, FeatureView, Prediction } from '../types';
import { CameraIcon, UploadIcon, CloseIcon, RefreshIcon } from './icons/ActionIcons';
import { FirstAidIcon } from './icons/FeatureIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { WoundAnalysisCard } from './WoundAnalysisCard';
import { classifyImage, loadModel, toDataUrl } from '../lib/imageModel';
import { ModelNotice } from './Offline';
import { isSaved } from '../lib/modelCache';
import { analyzeWound } from '../lib/offline';
import { addFeedback, addHistory } from '../lib/store';
import { SKIN_CARE, WOUND_EMERGENCY_SIGNS } from '../data/skinCare';
import { PageHeader, ModelBadge, Card, ConfidenceRing, ConfidenceBars, UrgencyChip, Modal, Button, EmptyState } from './ui';
import { create, db } from '../lib/db';
import { ClockIcon } from './icons/ShellIcons';

interface WoundScannerProps {
  pet: Pet;
  onBack: () => void;
  onSelectFeature: (view: FeatureView) => void;
}

export const WoundScanner: React.FC<WoundScannerProps> = ({ pet, onBack, onSelectFeature }) => {
  const [showPast, setShowPast] = useState(false);
  const past = useLiveQuery(() => db.t('skinScans').where('petId').equals(pet.id).reverse().sortBy('createdAt'), [pet.id]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<WoundAnalysisResult | null>(null);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [feedbackSaved, setFeedbackSaved] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isDragging, setIsDragging] = useState(false);
  const [modelAcc, setModelAcc] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragCounter = useRef(0);

  useEffect(() => {
    let objectUrl: string | null = null;
    if (imageFile) {
      objectUrl = URL.createObjectURL(imageFile);
      setPreviewUrl(objectUrl);
      setError(null);
      setAnalysis(null);
    } else {
      setPreviewUrl(null);
    }
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageFile]);

  const handleFileSelect = (file: File | null | undefined) => {
    if (!file) return;
    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|gif|webp|bmp)$/i.test(file.name);
    if (isImage) {
      setImageFile(file);
      loadModel('skin').catch(() => {}); // start the download while the owner looks at the photo; errors surface on Analyse
    } else setError('Please select a valid image file (e.g., JPEG, PNG, GIF, WebP).');
  };

  const stop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const handleDragEnter = (e: React.DragEvent<HTMLElement>) => {
    stop(e);
    dragCounter.current++;
    if (e.dataTransfer.items?.length) setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent<HTMLElement>) => {
    stop(e);
    dragCounter.current--;
    if (dragCounter.current === 0) setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    stop(e);
    setIsDragging(false);
    dragCounter.current = 0;
    if (e.dataTransfer.files?.length) handleFileSelect(e.dataTransfer.files[0]);
  };

  const handleClear = useCallback(() => {
    setImageFile(null);
    setAnalysis(null);
    setPredictions([]);
    setFeedbackSaved(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleAnalyze = async () => {
    if (!imageFile) return;
    setIsLoading(true);
    setError(null);
    setAnalysis(null);
    try {
      const out = await classifyImage('skin', imageFile, setProgress);
      const result = analyzeWound(out.predictions, out.meta.unsure_below);
      setPredictions(out.predictions);
      setModelAcc(out.meta.test_accuracy ?? null);
      setAnalysis(result);
      addHistory('Skin scan', `${result.urgencyLevel}: ${result.issueType}`, pet.id);
      create('skinScans', { petId: pet.id, label: out.predictions[0].label, confidence: out.predictions[0].prob, urgency: result.urgencyLevel, image: await toDataUrl(imageFile) })
        .catch(e => console.error('Skin scan not saved', e));
    } catch (err) {
      console.error('Skin model failed:', err);
      // Not saved yet and the download failed: say so plainly instead of blaming the photo.
      setError(await isSaved('skin') ? 'PetGuide couldn\'t check this photo. Please try another one.' : 'The skin check needs a one-time download, and PetGuide couldn\'t reach the internet. Connect and try again, or save it for offline use in Settings.');
    } finally {
      setIsLoading(false);
    }
  };

  const saveFeedback = async (label: string) => {
    if (!imageFile || !predictions.length) return;
    addFeedback({ task: 'skin', label, predicted: predictions[0].label, confidence: predictions[0].prob, image: await toDataUrl(imageFile) });
    setFeedbackSaved(label);
  };

  const closeCamera = useCallback(() => setIsCameraOpen(false), []);

  useEffect(() => {
    if (!isCameraOpen) return;
    const startStream = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch (err) {
        console.error(`Error opening ${facingMode} camera`, err);
        if (facingMode === 'environment') setFacingMode('user');
        else {
          setError('Could not access camera. Please grant permission.');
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
    canvas.toBlob(blob => blob && handleFileSelect(new File([blob], 'wound_capture.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.95);
  };

  const top = predictions[0];
  const unsure = !!analysis?.issueType.startsWith('Uncertain');

  return (
    <div
      className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={stop}
      onDrop={handleDrop}
    >
      <PageHeader icon={<FirstAidIcon />} title="Skin scanner" onBack={onBack}
        actions={<Button tone="secondary" onClick={() => setShowPast(true)} className="shrink-0 px-3 sm:px-4" aria-label={`Past scans (${past?.length ?? 0})`}><ClockIcon className="w-5 h-5" /><span className="hidden sm:inline">Past scans</span></Button>}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2">A rough first look at a skin problem from one photo. <ModelBadge /></span>} />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-5 items-start">
        {/* Photo */}
        <Card className="p-5 space-y-4">
          <label
            htmlFor={!isLoading ? 'wound-scanner-upload' : ''}
            className={`block w-full aspect-[4/3] rounded-2xl border-2 border-dashed overflow-hidden relative transition ${isDragging ? 'border-brand-400 bg-brand-50' : 'border-slate-300 bg-slate-50 hover:border-brand-300'} ${isLoading ? 'cursor-wait' : 'cursor-pointer'}`}
          >
            {previewUrl ? (
              <>
                <img src={previewUrl} alt="Photo to scan" className="w-full h-full object-cover" />
                {isLoading && <div className="absolute inset-0 scan-sweep" aria-hidden="true" />}
              </>
            ) : (
              <span className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 pointer-events-none">
                <span className="w-14 h-14 rounded-2xl bg-surface grid place-items-center mb-3"><UploadIcon className="w-6 h-6 text-brand-600" /></span>
                <span className="font-semibold text-slate-800">{isDragging ? 'Drop the photo here' : 'Add a close-up photo'}</span>
                <span className="text-sm text-slate-500 mt-1">Drag and drop, or click to browse. Good light, in focus, fur parted.</span>
              </span>
            )}
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label htmlFor={isLoading ? '' : 'wound-scanner-upload'} className={`h-12 rounded-xl font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center gap-2 transition ${isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
              <UploadIcon className="w-5 h-5" /> {imageFile ? 'Change photo' : 'Browse'}
            </label>
            <button onClick={() => setIsCameraOpen(true)} disabled={isLoading} className="h-12 rounded-xl font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center gap-2 transition disabled:opacity-50">
              <CameraIcon className="w-5 h-5" /> Camera
            </button>
          </div>
          {imageFile && !analysis && (
            <button onClick={handleAnalyze} disabled={isLoading}
              className="w-full h-12 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-60 transition flex items-center justify-center gap-2">
              {isLoading ? <span className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin" /> : <SparklesIcon className="w-5 h-5" />}
              {isLoading ? 'Scanning…' : `Scan ${pet.name}'s skin`}
            </button>
          )}
          {!analysis && <ModelNotice task="skin" progress={isLoading ? progress : null} />}
          {analysis && <button onClick={handleClear} className="w-full h-12 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-50 transition">Scan another photo</button>}
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3" role="alert">{error}</p>}
        </Card>

        {/* Result or guidance */}
        {analysis && top ? (
          <div className="space-y-4 animate-rise">
            <Card className="p-5">
              <div className="flex items-center gap-5">
                <ConfidenceRing value={top.prob} tone={unsure ? 'text-amber-500' : 'text-brand-500'} label="Top match confidence" />
                <div className="min-w-0">
                  <p className="text-sm text-slate-500">{unsure ? 'No clear match. Closest is' : 'Best match'}</p>
                  <p className="font-display text-xl font-semibold text-slate-900">{SKIN_CARE[top.label]?.name ?? top.label}</p>
                  <div className="mt-2"><UrgencyChip level={analysis.urgencyLevel} /></div>
                </div>
              </div>
              <div className="mt-5"><ConfidenceBars predictions={predictions.slice(0, 3)} labelOf={l => SKIN_CARE[l]?.name ?? l} muted={unsure} /></div>
              <p className="mt-4 text-xs text-slate-500 leading-relaxed">
                {modelAcc != null ? `On photos it never saw in training, this model was right ${Math.round(modelAcc * 100)}% of the time.` : 'This model has limited accuracy.'} Treat it as a hint, and see a vet if you're worried.
              </p>
              <div className="mt-4 pt-4 border-t border-slate-200">
                {feedbackSaved ? (
                  <p className="text-sm text-slate-600">Saved as "{SKIN_CARE[feedbackSaved]?.name ?? feedbackSaved}". It stays on this device.</p>
                ) : (
                  <label className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
                    Has a vet confirmed what it is?
                    <select defaultValue="" onChange={e => e.target.value && saveFeedback(e.target.value)} className="h-11 px-3 rounded-xl border border-slate-300 bg-surface text-slate-800">
                      <option value="" disabled>Vet's diagnosis…</option>
                      {Object.entries(SKIN_CARE).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
                    </select>
                  </label>
                )}
              </div>
            </Card>
            <WoundAnalysisCard analysis={analysis} onSelectFeature={onSelectFeature} />
          </div>
        ) : (
          <div className="space-y-4">
            <Card className="p-5 bg-red-50 border-red-200">
              <p className="font-semibold text-red-800">Skip the scan and go to a vet now if you see:</p>
              <ul className="mt-2 space-y-1.5 text-sm text-red-800">
                {WOUND_EMERGENCY_SIGNS.map(s => <li key={s} className="flex gap-2"><span className="mt-2 w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />{s}</li>)}
              </ul>
            </Card>
            <Card className="p-5">
              <p className="font-semibold text-slate-900">What it can recognise</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.values(SKIN_CARE).map(v => <span key={v.name} className="px-3 py-1 rounded-full bg-slate-100 text-sm text-slate-700">{v.name}</span>)}
              </div>
              <p className="mt-4 text-sm text-slate-500 leading-relaxed">
                Trained on a small public dataset of a few hundred photos. It is a low-confidence tool and can't recognise anything outside these four groups. Accuracy figures are on the Data and models page.
              </p>
            </Card>
          </div>
        )}
      </div>

      {isCameraOpen && (
        <div className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center animate-fade-in">
          <video ref={videoRef} muted autoPlay playsInline className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`} />
          <div className="absolute top-4 right-4 z-50">
            <button onClick={closeCamera} className="p-2 rounded-full bg-black/50 hover:bg-black/70" aria-label="Close camera">
              <CloseIcon className="w-8 h-8 text-white" />
            </button>
          </div>
          <div className="absolute bottom-10 w-full px-10 flex items-center justify-between z-50">
            <button onClick={() => setFacingMode(p => (p === 'user' ? 'environment' : 'user'))} className="p-4 rounded-full bg-black/50 hover:bg-black/70 w-16 h-16 flex items-center justify-center" aria-label="Switch camera">
              <RefreshIcon className="w-7 h-7 text-white" />
            </button>
            <button onClick={handleCapture} className="p-2 rounded-full bg-white/20" aria-label="Capture photo">
              <div className="p-4 rounded-full bg-white">
                <CameraIcon className="w-8 h-8 text-slate-900" />
              </div>
            </button>
            <div className="w-16 h-16" />
          </div>
        </div>
      )}
      <input id="wound-scanner-upload" type="file" ref={fileInputRef} onChange={e => handleFileSelect(e.target.files?.[0])} accept="image/*" className="hidden" />
      <canvas ref={canvasRef} className="hidden" />
      <Modal open={showPast} onClose={() => setShowPast(false)} title={`${pet.name}'s past skin scans`}
        footer={<Button tone="secondary" onClick={() => setShowPast(false)}>Close</Button>}>
        {!past?.length ? (
          <EmptyState icon={<ClockIcon />} title="No scans yet">Each scan is saved here with a small photo, so you can compare how a spot changes.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-200">
            {past.map(c => (
              <li key={c.id} className="py-3 flex items-center gap-3">
                {c.image ? <img src={c.image} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" /> : <span className="w-14 h-14 rounded-xl bg-slate-100 shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{SKIN_CARE[c.label]?.name ?? c.label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{new Date(c.createdAt).toLocaleString()}, model confidence {Math.round(c.confidence * 100)}%</p>
                </div>
                {c.urgency && <UrgencyChip level={c.urgency} />}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
};
