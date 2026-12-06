import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { TaskItem, MeetingItem } from '../types';
import {
  CheckSquare,
  Calendar,
  Plus,
  CheckCircle2,
  Clock,
} from 'lucide-react';

const TasksMeetings: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'tasks' | 'meetings'>('tasks');
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState('medium');
  const [taskDueDate, setTaskDueDate] = useState('');

  const { data: tasks, isLoading: loadingTasks } = useQuery<TaskItem[]>({
    queryKey: ['crm_tasks'],
    queryFn: async () => (await api.get('/crm/tasks')).data,
    refetchInterval: 10000,
  });

  const { data: meetings, isLoading: loadingMeetings } = useQuery<MeetingItem[]>({
    queryKey: ['crm_meetings'],
    queryFn: async () => (await api.get('/crm/meetings')).data,
    refetchInterval: 10000,
  });

  const completeTaskMutation = useMutation({
    mutationFn: async (id: string) => await api.patch(`/crm/tasks/${id}/complete`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['crm_tasks'] }),
  });

  const createTaskMutation = useMutation({
    mutationFn: async () =>
      await api.post('/crm/tasks', {
        title: taskTitle,
        priority: taskPriority,
        due_date: taskDueDate || undefined,
      }),
    onSuccess: () => {
      setShowTaskModal(false);
      setTaskTitle('');
      queryClient.invalidateQueries({ queryKey: ['crm_tasks'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <CheckSquare className="w-6 h-6 text-indigo-400" />
            Tasks &amp; Follow-ups
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Track manual follow-up tasks and scheduled CRM meetings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('tasks')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              activeTab === 'tasks' ? 'bg-indigo-600 text-white' : 'bg-[#131B2E] text-slate-400 border border-slate-800'
            }`}
          >
            Tasks ({tasks?.length ?? 0})
          </button>
          <button
            onClick={() => setActiveTab('meetings')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              activeTab === 'meetings' ? 'bg-indigo-600 text-white' : 'bg-[#131B2E] text-slate-400 border border-slate-800'
            }`}
          >
            Meetings ({meetings?.length ?? 0})
          </button>
          <button
            onClick={() => setShowTaskModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Task
          </button>
        </div>
      </div>

      {activeTab === 'tasks' ? (
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl divide-y divide-slate-800/70">
          {loadingTasks ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading tasks...</div>
          ) : (tasks || []).length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">No tasks yet.</div>
          ) : (
            (tasks || []).map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-800/30">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => completeTaskMutation.mutate(t.id)}
                    className="text-slate-400 hover:text-emerald-400 cursor-pointer"
                    title="Complete task"
                  >
                    <CheckCircle2 className={`w-5 h-5 ${t.status === 'completed' ? 'text-emerald-400' : ''}`} />
                  </button>
                  <div>
                    <div className={`text-sm font-semibold ${t.status === 'completed' ? 'line-through text-slate-500' : 'text-white'}`}>
                      {t.title}
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                      <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {t.priority}
                      </span>
                      {t.due_date && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {new Date(t.due_date).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-400">{t.status}</span>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl divide-y divide-slate-800/70">
          {loadingMeetings ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading meetings...</div>
          ) : (meetings || []).length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">No meetings scheduled.</div>
          ) : (
            (meetings || []).map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-indigo-400" />
                  <div>
                    <div className="text-sm font-semibold text-white">{m.title}</div>
                    <div className="text-xs text-slate-400">
                      {new Date(m.start_time).toLocaleString()}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-400">{m.status}</span>
              </div>
            ))
          )}
        </div>
      )}

      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#0E1424] border border-slate-700 rounded-xl max-w-md w-full p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Create Follow-up Task</h3>
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Task title (e.g., Call Royal Wheels)"
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value)}
              className="w-full crm-input px-3 py-2 text-xs"
            >
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
            </select>
            <input
              type="date"
              value={taskDueDate}
              onChange={(e) => setTaskDueDate(e.target.value)}
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowTaskModal(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => taskTitle.trim() && createTaskMutation.mutate()}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                Create Task
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TasksMeetings;
