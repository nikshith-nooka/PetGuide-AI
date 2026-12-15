import React, { useState } from 'react';
import { PageHeader, Button, Card, Field, inputCls, useToast } from './ui';
import { Pet } from '../types';
import { SearchIcon } from './icons/FeatureIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { FOUND_PET_CHECKLIST, lostPetPoster } from '../lib/offline';
import { toDataUrl } from '../lib/photo';

interface LostAndFoundProps {
  pet: Pet;
  onBack: () => void;
}

type ActiveTab = 'lost' | 'found';

/** Draws the poster on a canvas (white, red border, photo, text) so it can be saved or shared as an image. All text,
 *  including what the owner typed, is drawn with fillText: it is painted as text, never parsed as markup. */
async function posterImage(text: string, photo: string | null): Promise<Blob> {
  const W = 1240, H = 1754, pad = 80; // A4 at 150 dpi
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#dc2626'; g.lineWidth = 24; g.strokeRect(12, 12, W - 24, H - 24);
  const [title, ...lines] = text.split('\n');
  g.textAlign = 'center'; g.fillStyle = '#dc2626'; g.font = '900 150px system-ui, sans-serif';
  g.fillText(title, W / 2, pad + 140);
  let y = pad + 200;
  if (photo) {
    const img = new Image(); img.src = photo; await img.decode();
    const k = Math.min((W - 2 * pad) / img.width, 700 / img.height);
    g.drawImage(img, (W - img.width * k) / 2, y, img.width * k, img.height * k); y += img.height * k + 70;
  } else y += 40;
  g.fillStyle = '#1e293b'; g.font = '600 44px system-ui, sans-serif';
  for (const line of lines) {
    if (!line) { y += 28; continue; }
    let cur = '';
    for (const w of line.split(' ')) {
      if (g.measureText(`${cur} ${w}`).width > W - 2 * pad && cur) { g.fillText(cur, W / 2, y); y += 58; cur = w; } else cur = cur ? `${cur} ${w}` : w;
    }
    g.fillText(cur, W / 2, y); y += 58;
  }
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Could not draw the poster'))), 'image/png'));
}

export const LostAndFound: React.FC<LostAndFoundProps> = ({ pet, onBack }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lost');
  const [lastSeen, setLastSeen] = useState('');
  const [markings, setMarkings] = useState('');
  const [usePhone, setUsePhone] = useState(true);
  const [phone, setPhone] = useState('');
  const [useEmail, setUseEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [chip, setChip] = useState(!!pet.microchip);
  const [contactError, setContactError] = useState<string>();
  // Prefilled from the profile photo; a new upload replaces it for this poster only.
  const [photo, setPhoto] = useState<string | null>(pet.photo ?? null);
  const [posterText, setPosterText] = useState('');
  const toast = useToast();

  // A cancelled file picker gives no file: keep the photo already on the poster. A new photo is checked and shrunk
  // on this device like every other photo (lib/photo.ts).
  const pickPhoto = async (f?: File) => {
    if (!f) return;
    try { setPhoto(await toDataUrl(f, 900)); } catch (e) { toast({ title: 'That photo couldn\'t be used', detail: (e as Error).message, tone: 'warning' }); }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(posterText);
      toast({ title: 'Poster text copied', detail: 'Paste it into a message or a local group post.', tone: 'success' });
    } catch {
      toast({ title: 'Couldn\'t copy', detail: 'Select the poster text and copy it by hand.', tone: 'warning' });
    }
  };
  const fileName = `lost-${pet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`;
  const saveImage = async () => {
    try {
      const url = URL.createObjectURL(await posterImage(posterText, photo));
      const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { toast({ title: 'Couldn\'t save the image', detail: (e as Error).message, tone: 'warning' }); }
  };
  const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([], 'x.png', { type: 'image/png' })] });
  const share = async () => {
    try {
      const file = new File([await posterImage(posterText, photo)], fileName, { type: 'image/png' });
      await navigator.share({ files: [file], title: `Lost: ${pet.name}`, text: posterText });
    } catch (e) { if ((e as Error).name !== 'AbortError') toast({ title: 'Couldn\'t share', detail: 'Save the image and share it from your photos instead.', tone: 'warning' }); }
  };

  const handleGeneratePoster = (e: React.FormEvent) => {
    e.preventDefault();
    const p = usePhone ? phone.trim() : '', m = useEmail ? email.trim() : '';
    if (!p && !m) { setContactError('Choose at least one way for people to reach you, and fill it in.'); return; }
    setContactError(undefined);
    setPosterText(lostPetPoster(pet, { lastSeen, markings, phone: p, email: m, microchip: chip }));
  };

  const [title, ...body] = posterText.split('\n');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<SearchIcon />} title="Lost and found" onBack={onBack} subtitle="A printable poster if your pet is missing, and what to do if you find one." />

      <div className="inline-flex p-1 rounded-full bg-raised border border-slate-200 mb-6" role="tablist" aria-label="Lost or found">
        {(['lost', 'found'] as const).map(tab => (
          <button key={tab} role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)}
            className={`press h-10 px-5 rounded-full text-sm font-semibold ${activeTab === tab ? 'bg-surface text-slate-900 shadow-lift' : 'text-slate-600 hover:text-slate-900'}`}>
            {tab === 'lost' ? 'My pet is lost' : 'I found a pet'}
          </button>
        ))}
      </div>

      <Card className="p-5 sm:p-6">
        {activeTab === 'lost' && (
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">Lost pet poster</h2>
            <p className="text-slate-600 mt-1 mb-6">Name, breed{pet.microchip ? ', microchip' : ''}{pet.photo ? ' and photo' : ''} come from {pet.name}'s profile. Add where and when they were last seen, and choose how people can reach you.</p>
            <form onSubmit={handleGeneratePoster} className="space-y-4">
              <Field id="lf-seen" label="Last seen (place, date and time)">
                <input name="last-seen" type="text" value={lastSeen} onChange={e => setLastSeen(e.target.value)} required className={inputCls()} placeholder="Elm Park, Tue 3 Dec around 6pm" />
              </Field>
              <Field id="lf-desc" label="Markings and distinguishing features (optional)">
                <input name="markings" type="text" value={markings} onChange={e => setMarkings(e.target.value)} className={inputCls()} placeholder="Tan with a white chest, red collar, shy" />
              </Field>
              <fieldset className="rounded-2xl border border-slate-200 p-4 space-y-3" aria-describedby={contactError ? 'lf-contact-err' : undefined}>
                <legend className="px-1 text-sm font-medium text-slate-700">What goes on the poster</legend>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 sm:w-40 min-h-[44px]"><input type="checkbox" checked={usePhone} onChange={e => setUsePhone(e.target.checked)} className="w-4 h-4 accent-brand-600" />Phone number</label>
                  {usePhone && <input name="phone" type="tel" autoComplete="tel" aria-label="Phone number for the poster" value={phone} onChange={e => setPhone(e.target.value)} className={inputCls(!!contactError)} />}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 sm:w-40 min-h-[44px]"><input type="checkbox" checked={useEmail} onChange={e => setUseEmail(e.target.checked)} className="w-4 h-4 accent-brand-600" />Email address</label>
                  {useEmail && <input name="email" type="email" autoComplete="email" aria-label="Email address for the poster" value={email} onChange={e => setEmail(e.target.value)} className={inputCls(!!contactError)} />}
                </div>
                {pet.microchip && <label className="inline-flex items-center gap-2 text-sm text-slate-700 min-h-[44px]"><input type="checkbox" checked={chip} onChange={e => setChip(e.target.checked)} className="w-4 h-4 accent-brand-600" />Microchip number ({pet.microchip})</label>}
                {contactError && <p id="lf-contact-err" className="text-sm text-red-700">{contactError}</p>}
                <p className="text-xs text-slate-500">The poster is made on this device. Nothing is uploaded or sent anywhere unless you share it yourself.</p>
              </fieldset>
              <Field id="lf-photo" label={photo ? 'Use a different photo (optional)' : 'Photo (optional)'}>
                <input name="photo" type="file" accept="image/*" onChange={e => pickPhoto(e.target.files?.[0])} className="block w-full text-sm text-slate-600 file:mr-3 file:h-10 file:px-4 file:rounded-full file:border-0 file:bg-raised file:font-semibold file:text-slate-800 hover:file:bg-slate-200" />
              </Field>
              <Button type="submit" className="w-full sm:w-auto"><SparklesIcon className="w-5 h-5" />Create poster</Button>
            </form>
            {posterText && (
              <div className="mt-6 space-y-3">
                <div id="printable-poster" className="theme-light mx-auto max-w-md border-4 border-red-600 rounded-lg p-6 text-center bg-white text-slate-800">
                  <p className="text-5xl font-black text-red-600 tracking-wide">{title}</p>
                  {photo && <img src={photo} alt={pet.name} className="mt-4 mx-auto max-h-72 object-contain rounded" />}
                  <pre className="mt-4 text-lg text-slate-800 whitespace-pre-wrap font-sans font-semibold">{body.join('\n')}</pre>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => window.print()}>Print poster</Button>
                  <Button tone="secondary" onClick={saveImage}>Save as image</Button>
                  {canShareFiles && <Button tone="secondary" onClick={share}>Share</Button>}
                  <Button tone="secondary" onClick={copy}>Copy text</Button>
                </div>
              </div>
            )}
          </div>
        )}
        {activeTab === 'found' && (
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">Found a pet?</h2>
            <p className="text-slate-600 mt-1 mb-6">What to do next, step by step.</p>
            <div className="p-4 bg-raised rounded-2xl">
              <pre className="text-sm text-slate-700 whitespace-pre-wrap font-sans">{FOUND_PET_CHECKLIST}</pre>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
