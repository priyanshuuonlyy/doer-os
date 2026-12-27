export type WidgetType =
  | 'social'
  | 'media'
  | 'utility'
  | 'intelligence'
  | 'event';

export interface WidgetLayout {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DashboardWidget {
  id: string;
  type: WidgetType;
  title: string;
  priority: number;
  temporary?: boolean;
  expandBehavior: 'panel' | 'fullscreen' | 'modal';
  refreshPolicy: 'manual' | 'interval' | 'stream';
  layout: WidgetLayout;
  dataSource: string;
}

export interface DockApp {
  id: string;
  label: string;
  icon: string;
  connected: boolean;
  unreadCount: number;
}

export interface DiscoveryEvent {
  id: string;
  title: string;
  category: string;
  summary: string;
  priority: number;
  temporaryWidgetId?: string;
}

export interface PersonalizationSummary {
  last7DaysTopics: string[];
  last30DaysThemes: string[];
  recommendedWidgets: string[];
  focusMode?: string;
}

export interface DashboardBootstrapPayload {
  assistantStatus: string;
  dockApps: DockApp[];
  widgets: DashboardWidget[];
  discoveryEvents: DiscoveryEvent[];
  personalization: PersonalizationSummary;
}
