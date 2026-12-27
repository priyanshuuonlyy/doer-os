export type DockAppId =
  | 'instagram'
  | 'whatsapp'
  | 'music'
  | 'files'
  | 'ai-tools';

export interface AssistantCommand {
  id: string;
  inputMode: 'text' | 'voice';
  content: string;
  createdAt: string;
}

export interface WidgetUsageSignal {
  widgetId: string;
  opens: number;
  expands: number;
  dismissals: number;
}
