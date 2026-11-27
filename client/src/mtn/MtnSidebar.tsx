import { memo, useCallback, useMemo, useRef, useState, Suspense } from 'react';
import { useSetAtom } from 'jotai';
import { useRecoilValue } from 'recoil';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Plus,
  Folder,
  Settings,
  Layers,
  FileText,
  ChevronRight,
  LayoutGrid,
  MessageSquare,
} from 'lucide-react';
import type { TModelSpec, TEndpointsConfig } from 'librechat-data-provider';
import type { NavLink } from '~/common';
import {
  DRAWER_Z_INDEX,
  MOBILE_DRAWER_ID,
  MOBILE_DRAWER_WIDTH,
} from '~/components/UnifiedSidebar/constants';
import { useActivePanel, useAssistantsMapContext, DEFAULT_PANEL } from '~/Providers';
import ConversationsSection from '~/components/UnifiedSidebar/ConversationsSection';
import { filesDialogTriggerAtom, showFilesDialogAtom } from '~/store/filesDialog';
import { useGetEndpointsQuery, useGetStartupConfig } from '~/data-provider';
import { useGetConversation, useLocalize, useNewConvo } from '~/hooks';
import useSelectMention from '~/hooks/Input/useSelectMention';
import { settingsOpenAtom } from '~/components/Nav/Settings';
import useNewChat from '~/hooks/Conversations/useNewChat';
import { lazyWithRecovery } from '~/lib/assets/lazy';
import SearchBar from '~/components/Nav/SearchBar';
import { MTN_SIDEBAR_ID } from './MtnTopBar';
import { cn } from '~/utils';
import Tools from './Tools';
import store from '~/store';
import './mtn-layout.css';

const AccountSettings = lazyWithRecovery(() => import('~/components/Nav/AccountSettings'));

/** Desktop sidebar width (px). */
export const MTN_SIDEBAR_WIDTH = 280;

type NavProps = {
  links: NavLink[];
  switchToHistory: boolean;
  /** Called after any navigation (closes the drawer on phones). */
  onNavigate: (afterSlide?: () => void) => void;
};

type SidebarNavProps = NavProps & {
  compact?: boolean;
  toolsOpen: boolean;
  onTools: () => void;
  onExpand: () => void;
  onCloseTools: () => void;
};

export function MtnSidebarNav({
  links,
  switchToHistory,
  onNavigate,
  compact,
  toolsOpen,
  onTools,
  onExpand,
  onCloseTools,
}: SidebarNavProps) {
  const localize = useLocalize();
  const location = useLocation();
  const navigate = useNavigate();
  const { active, setActive } = useActivePanel();
  const setShowFiles = useSetAtom(showFilesDialogAtom);
  const setFilesTrigger = useSetAtom(filesDialogTriggerAtom);
  const filesTrigger = useRef<HTMLButtonElement>(null);
  const [assistantsOpen, setAssistantsOpen] = useState(true);
  const searchEnabled = useRecoilValue(store.search).enabled;
  const builder = links.find((link) => link.id === 'agents');

  const { data: startupConfig } = useGetStartupConfig();
  const { data: endpointsConfig = {} as TEndpointsConfig } = useGetEndpointsQuery();
  const assistantsMap = useAssistantsMapContext();
  const getConversation = useGetConversation(0);
  const { newConversation } = useNewConvo();
  const specs = useMemo(
    () => startupConfig?.modelSpecs?.list ?? [],
    [startupConfig?.modelSpecs?.list],
  );
  const { onSelectSpec } = useSelectMention({
    modelSpecs: specs,
    assistantsMap,
    endpointsConfig,
    getConversation,
    newConversation,
    returnHandlers: true,
  });

  const onProjects = location.pathname.startsWith('/projects');
  const chatsActive = location.pathname.startsWith('/c/') && !toolsOpen && active === DEFAULT_PANEL;
  const otherLinks = useMemo(() => links.filter((link) => link.id !== DEFAULT_PANEL), [links]);

  const handlePanelSwitch = useCallback(() => {
    if (switchToHistory || active === 'agents') {
      onCloseTools();
    }
    onNavigate();
  }, [switchToHistory, active, onCloseTools, onNavigate]);
  const { handleNewChatClick } = useNewChat({ onNewChat: handlePanelSwitch });

  const openChats = useCallback(() => {
    onCloseTools();
    if (!location.pathname.startsWith('/c/') && !location.pathname.startsWith('/search')) {
      navigate('/c/new');
      onNavigate();
    }
    if (compact && active !== 'agents') {
      onExpand();
    }
  }, [onCloseTools, location.pathname, navigate, onNavigate, compact, active, onExpand]);

  const openProjects = useCallback(() => {
    onCloseTools();
    navigate('/projects');
    onNavigate();
  }, [onCloseTools, navigate, onNavigate]);

  const openFiles = useCallback(() => {
    setFilesTrigger(filesTrigger);
    setShowFiles(true);
  }, [setFilesTrigger, setShowFiles]);

  const selectSpec = useCallback(
    (spec: TModelSpec) => {
      onSelectSpec?.(spec);
      setActive(DEFAULT_PANEL);
      onNavigate();
    },
    [onSelectSpec, setActive, onNavigate],
  );

  return (
    <div className={cn('mtn-navigation flex shrink-0 flex-col gap-1', compact && 'mtn-compact')}>
      <a
        href="/c/new"
        className="mtn-newchat"
        data-testid="mtn-new-chat"
        aria-label={localize('com_ui_new_chat')}
        title={compact ? localize('com_ui_new_chat') : undefined}
        onClick={handleNewChatClick}
      >
        <Plus aria-hidden="true" />
        {!compact && localize('com_ui_new_chat')}
      </a>
      {!compact && searchEnabled && (
        <div className="mtn-chat-search flex">
          <SearchBar />
        </div>
      )}
      <nav aria-label={localize('com_mtn_main_navigation')} className="flex flex-col gap-0.5">
        <button
          type="button"
          className="mtn-nav-item"
          aria-label={localize('com_ui_chats')}
          title={compact ? localize('com_ui_chats') : undefined}
          aria-current={chatsActive ? 'page' : undefined}
          onClick={openChats}
        >
          <MessageSquare aria-hidden="true" />
          {!compact && localize('com_ui_chats')}
        </button>
        <button
          type="button"
          className="mtn-nav-item"
          aria-label={localize('com_ui_projects')}
          title={compact ? localize('com_ui_projects') : undefined}
          aria-current={onProjects && !toolsOpen && active === DEFAULT_PANEL ? 'page' : undefined}
          onClick={openProjects}
        >
          <Folder aria-hidden="true" />
          {!compact && localize('com_ui_projects')}
        </button>
        {(specs.length > 0 || builder) && (
          <button
            type="button"
            className="mtn-nav-item"
            aria-label={localize('com_ui_agents')}
            title={compact ? localize('com_ui_agents') : undefined}
            aria-current={active === 'agents' ? 'page' : undefined}
            aria-expanded={!compact && specs.length > 0 ? assistantsOpen : undefined}
            aria-controls={!compact && specs.length > 0 ? 'mtn-assistants-list' : undefined}
            onClick={() => {
              if (active === 'agents') {
                setActive(DEFAULT_PANEL);
              }
              if (specs.length === 0 && builder) {
                onNavigate(() => setActive(builder.id));
                return;
              }
              if (compact) {
                onExpand();
                setAssistantsOpen(true);
                return;
              }
              setAssistantsOpen((open) => !open);
            }}
          >
            <Layers aria-hidden="true" />
            {!compact && localize('com_ui_agents')}
          </button>
        )}
        <button
          type="button"
          className="mtn-nav-item"
          aria-label={localize('com_nav_my_files')}
          title={compact ? localize('com_nav_my_files') : undefined}
          ref={filesTrigger}
          onClick={openFiles}
        >
          <FileText aria-hidden="true" />
          {!compact && localize('com_nav_my_files')}
        </button>
        {otherLinks.length > 0 && (
          <button
            id="mtn-tools-trigger"
            type="button"
            className="mtn-nav-item"
            aria-label={localize('com_mtn_more_tools')}
            title={compact ? localize('com_mtn_more_tools') : undefined}
            aria-expanded={toolsOpen}
            aria-current={toolsOpen && active !== 'agents' ? 'page' : undefined}
            aria-controls={toolsOpen ? 'mtn-tools' : undefined}
            onClick={onTools}
          >
            <LayoutGrid aria-hidden="true" />
            {!compact && (
              <>
                <span className="flex-1">{localize('com_mtn_more_tools')}</span>
                <ChevronRight className="rtl:rotate-180" aria-hidden="true" />
              </>
            )}
          </button>
        )}
      </nav>
      {!compact && specs.length > 0 && (
        <section className="mtn-sidebar-divider mt-2 pt-1" hidden={!assistantsOpen}>
          <h2 className="mtn-section-title">{localize('com_ui_assistants')}</h2>
          <ul id="mtn-assistants-list">
            {specs.map((spec) => (
              <li key={spec.name}>
                <button
                  type="button"
                  className="mtn-subitem"
                  aria-label={localize('com_mtn_start_chat_with', { 0: spec.label })}
                  title={spec.description ?? spec.label}
                  onClick={() => selectSpec(spec)}
                >
                  {spec.iconURL?.startsWith('/') ? (
                    <img src={spec.iconURL} alt="" />
                  ) : (
                    <Layers aria-hidden="true" />
                  )}
                  <span className="min-w-0 truncate">{spec.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function MtnUserCard({ compact }: { compact: boolean }) {
  const localize = useLocalize();
  const setShowSettings = useSetAtom(settingsOpenAtom);
  return (
    <div className="mtn-sidebar-divider flex shrink-0 items-center gap-1 p-2">
      <div className={cn('min-w-0 flex-1', compact && 'hidden')}>
        <Suspense fallback={<div className="h-12" />}>
          <AccountSettings subtitle={localize('com_mtn_role_employee')} />
        </Suspense>
      </div>
      <button
        type="button"
        className="mtn-topbar-btn mtn-card-btn shrink-0"
        aria-label={localize('com_nav_settings')}
        title={localize('com_nav_settings')}
        onClick={() => setShowSettings(true)}
      >
        <Settings className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}

function MtnSidebarContent(props: SidebarNavProps) {
  const navigation = <MtnSidebarNav {...props} />;
  const account = <MtnUserCard compact={props.compact === true} />;
  return (
    <div id={MTN_SIDEBAR_ID} className="flex h-full min-h-0 flex-col">
      {props.compact ? (
        <>
          {navigation}
          <div className="flex-1" />
          {account}
        </>
      ) : (
        <div id="chat-history-nav" className="min-h-0 flex-1">
          <ConversationsSection
            showSearch={false}
            navigation={navigation}
            account={<div className="mt-auto">{account}</div>}
          />
        </div>
      )}
    </div>
  );
}

export type MtnSidebarProps = NavProps & {
  isSmallScreen: boolean;
  expanded: boolean;
  isSliding: boolean;
  onExpand: () => void;
};

function MtnSidebar({
  links,
  expanded,
  isSliding,
  isSmallScreen,
  switchToHistory,
  onNavigate,
  onExpand,
}: MtnSidebarProps) {
  const localize = useLocalize();
  const { active, setActive } = useActivePanel();
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const tool = links.find(
    (link) => link.id === active && link.id !== DEFAULT_PANEL && link.Component,
  );
  const toolsOpen = directoryOpen || tool != null;
  const builderOpen = tool?.id === 'agents';
  const compact = !isSmallScreen && (!expanded || builderOpen);

  const closeTools = useCallback(() => {
    setDirectoryOpen(false);
    setActive(DEFAULT_PANEL);
  }, [setActive]);
  const toggleTools = () => {
    if (toolsOpen) {
      closeTools();
      return;
    }
    onNavigate(() => setDirectoryOpen(true));
  };
  const nav = (
    <MtnSidebarContent
      links={links}
      compact={compact}
      switchToHistory={switchToHistory}
      onNavigate={onNavigate}
      toolsOpen={toolsOpen}
      onTools={toggleTools}
      onCloseTools={closeTools}
      onExpand={onExpand}
    />
  );

  return (
    <>
      {isSmallScreen ? (
        <div
          id={MOBILE_DRAWER_ID}
          data-testid="mtn-sidebar"
          data-unpainted={expanded || isSliding ? undefined : ''}
          className={cn(
            'mtn-sidebar mtn-drawer dark absolute inset-y-0 inset-s-0 flex touch-pan-y flex-col',
            expanded ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full',
          )}
          style={{ width: MOBILE_DRAWER_WIDTH, zIndex: DRAWER_Z_INDEX }}
          inert={!expanded ? '' : undefined}
        >
          {nav}
        </div>
      ) : (
        <aside
          data-testid="mtn-sidebar"
          aria-label={localize('com_nav_control_panel')}
          className="mtn-sidebar mtn-sidebar-desktop dark relative h-full shrink-0 overflow-hidden"
          style={{ width: compact ? 56 : MTN_SIDEBAR_WIDTH }}
        >
          {nav}
        </aside>
      )}
      {toolsOpen && (
        <Tools
          links={links}
          tool={tool}
          mobile={isSmallScreen}
          onClose={closeTools}
          onBack={() => {
            setActive(DEFAULT_PANEL);
            setDirectoryOpen(true);
          }}
          onSelect={(link, event) => {
            if (link.onClick) {
              closeTools();
              link.onClick(event);
            } else {
              setDirectoryOpen(false);
              setActive(link.id);
            }
          }}
        />
      )}
    </>
  );
}

export default memo(MtnSidebar);
