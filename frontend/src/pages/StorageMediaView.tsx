import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { HardDrive, Upload, Sparkles, Trash2, Copy, CheckCircle2 } from 'lucide-react';

const StorageMediaView: React.FC = () => {
  const queryClient = useQueryClient();
  const [bannerTitle, setBannerTitle] = useState('MINDMANTHAN SOFTWARE SOLUTIONS');
  const [bannerSubtitle, setBannerSubtitle] = useState('Custom Software, Web & Automation');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const { data: statusData } = useQuery<any>({
    queryKey: ['storage_status'],
    queryFn: async () => (await api.get('/storage/status')).data,
  });

  const { data: filesData } = useQuery<any>({
    queryKey: ['storage_list'],
    queryFn: async () => (await api.get('/storage/list')).data,
  });

  const generateBannerMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/storage/generate-creative', {
          headline: bannerTitle,
          subheadline: bannerSubtitle,
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['storage_list'] });
      notify('AI Social Banner generated & saved to storage!');
    },
  });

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
            Media &amp; MinIO Object Storage
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Upload outreach media assets, generate social creative banners, and manage MinIO objects.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          Storage: {statusData?.status || 'Connected'}
        </span>
      </div>

      {toast && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Upload Media Asset</h2>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-6 cursor-pointer transition">
            <Upload className="w-6 h-6 text-indigo-400 mb-2" />
            <span className="text-xs font-semibold text-slate-300">Click to upload image or PDF asset</span>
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

        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Generate Social Banner</h2>
          <input
            type="text"
            value={bannerTitle}
            onChange={(e) => setBannerTitle(e.target.value)}
            className="w-full crm-input px-3 py-2 text-xs"
            placeholder="Headline"
          />
          <input
            type="text"
            value={bannerSubtitle}
            onChange={(e) => setBannerSubtitle(e.target.value)}
            className="w-full crm-input px-3 py-2 text-xs"
            placeholder="Subheadline"
          />
          <button
            onClick={() => generateBannerMutation.mutate()}
            disabled={generateBannerMutation.isPending}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generateBannerMutation.isPending ? 'Generating...' : 'Generate Banner Asset'}
          </button>
        </div>
      </div>

      <div className="bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-3.5 border-b border-slate-800 bg-[#131B2E] text-xs font-bold text-slate-300">
          Stored Objects ({files.length})
        </div>
        <div className="divide-y divide-slate-800/70">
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
  );
};

export default StorageMediaView;
