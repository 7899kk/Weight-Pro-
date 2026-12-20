'use client';

import { localDateStr } from '@/lib/date';
import { useState } from 'react';
import { useAppStore } from '@/stores/app-store';
import { toast } from 'sonner';

export default function ProgressPhotosPage() {
  const { progressPhotos, addProgressPhoto, removeProgressPhoto, bodyStats } = useAppStore();
  const [showAdd, setShowAdd] = useState(false);
  const [notes, setNotes] = useState('');

  const handleAddPhoto = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        // Compress to a small JPEG so photos do not fill localStorage.
        const img = new Image();
        img.onload = () => {
          const maxDim = 720;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          let dataUrl = reader.result as string;
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          }
          try {
            addProgressPhoto({
              id: Date.now().toString(),
              date: localDateStr(),
              photo: dataUrl,
              weight: bodyStats?.currentWeight,
              notes,
            });
            setNotes('');
            setShowAdd(false);
          } catch {
            toast.error('Storage is full. Delete old photos or export a backup.');
          }
        };
        img.onerror = () => toast.error('Could not read that image. Try another photo.');
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  return (
    <div className="min-h-screen bg-[#0a0c10] pb-24">
      <div className="sticky top-0 z-10 bg-[#0a0c10]/88 backdrop-blur-md border-b border-white/[0.06] px-4 py-3 flex items-center gap-3">
        <button onClick={() => useAppStore.getState().goBack()} className="p-2 rounded-lg hover:bg-white/[0.06]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </button>
        <h1 className="text-lg font-semibold">Progress Photos</h1>
      </div>
      <div className="p-4">
        <button
          onClick={() => setShowAdd(true)}
          className="w-full py-3 bg-gradient-to-r from-[#7c6cff] to-[#a99bff] text-white rounded-xl font-semibold mb-4 active:scale-95 transition-transform"
        >
          Add progress photo
        </button>
        {showAdd && (
          <div className="edge-card p-4 mb-4">
            <input
              type="text"
              placeholder="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-white/10 bg-white/[0.04] mb-3 text-white"
            />
            <div className="flex gap-2">
              <button onClick={handleAddPhoto} className="flex-1 py-2 bg-gradient-to-r from-[#7c6cff] to-[#a99bff] text-white rounded-lg font-medium">Choose photo</button>
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 bg-white/[0.06] rounded-lg font-medium">Cancel</button>
            </div>
          </div>
        )}
        {progressPhotos.length === 0 ? (
          <div className="text-center py-12 text-[#7b8598]">
            <p className="font-medium">No progress photos yet</p>
            <p className="text-sm mt-1">Take weekly photos to track your visual progress</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {progressPhotos.map((photo) => (
              <div key={photo.id} className="edge-card overflow-hidden">
                <div className="aspect-square bg-white/[0.04]">
                  <img src={photo.photo} alt="Progress" className="w-full h-full object-cover" />
                </div>
                <div className="p-2">
                  <p className="text-xs text-[#7b8598]">{photo.date}</p>
                  {photo.weight && <p className="text-xs font-medium">{photo.weight} kg</p>}
                  {photo.notes && <p className="text-xs text-[#7b8598] truncate">{photo.notes}</p>}
                  <button onClick={() => removeProgressPhoto(photo.id)} className="text-xs text-red-400 mt-1">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
