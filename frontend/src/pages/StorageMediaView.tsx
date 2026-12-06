import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import {
  HardDrive,
  Upload,
  Sparkles,
  Trash2,
  Copy,
  CheckCircle2,
  Image as ImageIcon,
  Volume2,
  Video,
  AlertCircle,
  Loader2,
} from 'lucide-react';

const StorageMediaView: React.FC = () => {
  const queryClient = useQueryClient();
  const [studioTab, setStudioTab] = useState<'image' | 'audio' | 'video'>('image');

  // Image state
  const [imagePrompt, setImagePrompt] = useState(
    'Modern dark-themed SaaS dashboard promo banner for MINDMANTHAN SOFTWARE SOLUTIONS, clean typography, indigo glow'
  );
  const [imageAspect, setImageAspect] = useState('16:9');
  const [generatedImage, setGeneratedImage] = useState<any>(null);

  // Audio / TTS state
  const [audioText, setAudioText] = useState(
    'Hello! Welcome to MINDMANTHAN SOFTWARE SOLUTIONS. We help businesses automate operations and scale faster.'
  );
  const [voiceName, setVoiceName] = useState('Kore');
  const [generatedAudio, setGeneratedAudio] = useState<any>(null);

  // Video state
  const [videoPrompt, setVideoPrompt] = useState(
    'Smooth cinematic 3D animation of an AI analytics dashboard glowing in dark mode, futuristic studio lighting'
  );
  const [videoAspect, setVideoAspect] = useState('16:9');
  const [videoOp, setVideoOp] = useState<string | null>(null);
  const [generatedVideo, setGeneratedVideo] = useState<any>(null);

  const [toast, setToast] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);
  const notify = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4500);
  };

  const { data: statusData } = useQuery<any>({
    queryKey: ['storage_status'],
    queryFn: async () => (await api.get('/storage/status')).data,
  });

  const { data: filesData } = useQuery<any>({
    queryKey: ['storage_list'],
    queryFn: async () => (await api.get('/storage/list')).data,
  });

  const apiBase = (api.defaults.baseURL || '/api/v1').replace(/\/api\/v1\/?$/, '');

  const imageMutation = useMutation({
    mutationFn: async () =>
      (await api.post('/storage/ai/generate-image', { prompt: imagePrompt, aspect_ratio: imageAspect })).data,
    onSuccess: (res) => {
      setGeneratedImage(res);
      queryClient.invalidateQueries({ queryKey: ['storage_list'] });
      notify(`Image generated via ${res.provider} (${res.model})!`);
    },
    onError: (err: any) => notify(err?.response?.data?.detail || 'Image generation failed', 'err'),
  });

  const audioMutation = useMutation({
    mutationFn: async () =>
      (await api.post('/storage/ai/generate-audio', { text: audioText, voice_name: voiceName })).data,
    onSuccess: (res) => {
      if (res.success) {
        setGeneratedAudio(res);
        queryClient.invalidateQueries({ queryKey: ['storage_list'] });
        notify(`Audio generated with voice ${res.voice}!`);
      } else {
        notify(res.error || 'Audio generation requires GEMINI_API_KEY in Settings', 'err');
      }
    },
    onError: (err: any) => notify(err?.response?.data?.detail || 'Audio generation failed', 'err'),
  });

  const videoMutation = useMutation({
    mutationFn: async () =>
      (await api.post('/storage/ai/generate-video', { prompt: videoPrompt, aspect_ratio: videoAspect })).data,
    onSuccess: (res) => {
      if (res.success && res.operation_name) {
        setVideoOp(res.operation_name);
        notify('Video generation started! Polling status automatically...');
      } else {
        notify(res.error || 'Video generation requires GEMINI_API_KEY in Settings', 'err');
      }
    },
    onError: (err: any) => notify(err?.response?.data?.detail || 'Video generation failed', 'err'),
  });

  // Poll Veo operation while active
  useEffect(() => {
    if (!videoOp) return;
    const timer = setInterval(async () => {
      try {
        const res = (await api.get('/storage/ai/video-status', { params: { operation_name: videoOp } })).data;
        if (res.done) {
          setVideoOp(null);
          if (res.success) {
            setGeneratedVideo(res);
            queryClient.invalidateQueries({ queryKey: ['storage_list'] });
            notify('AI Video is ready!');
          } else {
            notify(res.error || 'Video generation failed', 'err');
          }
        }
      } catch {
        setVideoOp(null);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [videoOp]);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return (
        await api.post('/storage/upload', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      ).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['storage_list'] });
      notify('File uploaded to MinIO storage!');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (objectName: string) =>
      (await api.delete('/storage/delete', { params: { object_name: objectName } })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['storage_list'] });
      notify('Asset deleted.');
    },
  });

  const files = filesData?.files || filesData?.objects || [];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <HardDrive className="w-6 h-6 text-cyan-400" />
            AI Multimodal Studio &amp; Media Storage
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Generate AI Images (Gemini 2.5 / OpenRouter), Voiceovers (Gemini TTS), and Videos (Veo), plus manage MinIO assets.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          Storage: {statusData?.status || 'Connected'}
        </span>
      </div>

      {toast && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            toast.type === 'err'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          {toast.type === 'err' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          {toast.text}
        </div>
      )}

      {/* AI MULTIMODAL STUDIO */}
      <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Gemini 2.5 &amp; OpenRouter Multimodal Studio</h2>
          </div>
          <div className="flex gap-1.5">
            {[
              { key: 'image', label: 'Image (Gemini 2.5)', icon: ImageIcon },
              { key: 'audio', label: 'Audio / TTS', icon: Volume2 },
              { key: 'video', label: 'Video (Veo)', icon: Video },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  onClick={() => setStudioTab(t.key as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    studioTab === t.key ? 'bg-indigo-600 text-white' : 'bg-[#131B2E] text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {studioTab === 'image' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <textarea
                rows={4}
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                className="w-full crm-input px-3 py-2 text-xs"
                placeholder="Describe the image you want to generate..."
              />
              <div className="flex items-center gap-3">
                <select
                  value={imageAspect}
                  onChange={(e) => setImageAspect(e.target.value)}
                  className="crm-input px-3 py-2 text-xs"
                >
                  <option value="16:9">16:9 Landscape</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="9:16">9:16 Portrait / Reel</option>
                </select>
                <button
                  onClick={() => imageMutation.mutate()}
                  disabled={!imagePrompt.trim() || imageMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {imageMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {imageMutation.isPending ? 'Generating Image...' : 'Generate Image'}
                </button>
              </div>
              {generatedImage?.note && <p className="text-[11px] text-amber-300">{generatedImage.note}</p>}
            </div>

            <div className="bg-[#090D16] border border-slate-800 rounded-xl flex items-center justify-center min-h-[200px] overflow-hidden p-2">
              {generatedImage?.url ? (
                <img
                  src={`${apiBase}${generatedImage.url}`}
                  alt="AI Generated"
                  className="max-h-64 rounded-lg object-contain"
                />
              ) : (
                <span className="text-xs text-slate-500">Generated image preview will appear here</span>
              )}
            </div>
          </div>
        )}

        {studioTab === 'audio' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <textarea
                rows={4}
                value={audioText}
                onChange={(e) => setAudioText(e.target.value)}
                className="w-full crm-input px-3 py-2 text-xs"
                placeholder="Enter script for voiceover / TTS..."
              />
              <div className="flex items-center gap-3">
                <select
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  className="crm-input px-3 py-2 text-xs"
                >
                  <option value="Kore">Kore (Warm &amp; Clear)</option>
                  <option value="Puck">Puck (Upbeat)</option>
                  <option value="Charon">Charon (Deep)</option>
                  <option value="Aoede">Aoede (Expressive)</option>
                  <option value="Fenrir">Fenrir (Authoritative)</option>
                </select>
                <button
                  onClick={() => audioMutation.mutate()}
                  disabled={!audioText.trim() || audioMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {audioMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {audioMutation.isPending ? 'Synthesizing...' : 'Generate Audio'}
                </button>
              </div>
            </div>

            <div className="bg-[#090D16] border border-slate-800 rounded-xl flex flex-col items-center justify-center min-h-[160px] p-4 gap-3">
              {generatedAudio?.url ? (
                <>
                  <audio controls src={`${apiBase}${generatedAudio.url}`} className="w-full" />
                  <a
                    href={`${apiBase}${generatedAudio.url}`}
                    download
                    className="text-xs text-indigo-400 hover:underline font-semibold"
                  >
                    Download WAV Audio
                  </a>
                </>
              ) : (
                <span className="text-xs text-slate-500">Generated audio player will appear here</span>
              )}
            </div>
          </div>
        )}

        {studioTab === 'video' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <textarea
                rows={4}
                value={videoPrompt}
                onChange={(e) => setVideoPrompt(e.target.value)}
                className="w-full crm-input px-3 py-2 text-xs"
                placeholder="Describe the video scene..."
              />
              <div className="flex items-center gap-3">
                <select
                  value={videoAspect}
                  onChange={(e) => setVideoAspect(e.target.value)}
                  className="crm-input px-3 py-2 text-xs"
                >
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Vertical</option>
                </select>
                <button
                  onClick={() => videoMutation.mutate()}
                  disabled={!videoPrompt.trim() || videoMutation.isPending || Boolean(videoOp)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {videoMutation.isPending || videoOp ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Video className="w-3.5 h-3.5" />
                  )}
                  {videoOp ? 'Rendering Video (Polling)...' : 'Generate Video'}
                </button>
              </div>
            </div>

            <div className="bg-[#090D16] border border-slate-800 rounded-xl flex items-center justify-center min-h-[200px] p-2">
              {generatedVideo?.url ? (
                <video controls src={`${apiBase}${generatedVideo.url}`} className="max-h-64 rounded-lg" />
              ) : (
                <span className="text-xs text-slate-500">
                  {videoOp ? 'Veo is rendering your video... checking every 5s.' : 'Generated MP4 video will appear here'}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Upload & Stored Objects */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Upload Media Asset</h2>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-6 cursor-pointer transition">
            <Upload className="w-6 h-6 text-indigo-400 mb-2" />
            <span className="text-xs font-semibold text-slate-300">Click to upload image, audio, video, or PDF</span>
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadMutation.mutate(file);
              }}
            />
          </label>
        </div>

        <div className="lg:col-span-2 bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-3.5 border-b border-slate-800 bg-[#131B2E] text-xs font-bold text-slate-300">
            Stored Objects ({files.length})
          </div>
          <div className="divide-y divide-slate-800/70 max-h-72 overflow-y-auto">
            {files.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No objects in storage yet.</div>
            ) : (
              files.map((f: any, idx: number) => {
                const name = typeof f === 'string' ? f : f.object_name || f.name;
                return (
                  <div key={name || idx} className="p-3.5 flex items-center justify-between text-xs">
                    <span className="text-white font-medium truncate">{name}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(`/api/v1/storage/files/${name}`);
                          notify('Copied file path!');
                        }}
                        className="p-1.5 rounded-lg bg-[#131B2E] hover:bg-slate-800 text-slate-300 cursor-pointer"
                        title="Copy path"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteMutation.mutate(name)}
                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StorageMediaView;
