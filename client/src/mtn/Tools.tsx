import { useLayoutEffect, useRef, useState } from 'react';
import * as Ariakit from '@ariakit/react';
import { ArrowLeft, ChevronRight, Search, X } from 'lucide-react';
import type { MouseEvent } from 'react';
import type { NavLink } from '~/common';
import { useLocalize } from '~/hooks';
import { cn } from '~/utils';

const groups = [
  { title: 'com_mtn_tools_create', ids: ['agents', 'assistants', 'skills', 'prompts'] },
  { title: 'com_mtn_tools_personalise', ids: ['memories', 'bookmarks'] },
  { title: 'com_mtn_tools_advanced', ids: ['parameters', 'mcp-builder'] },
] as const;

const groupById = new Map<string, string>(
  groups.flatMap(({ title, ids }) => ids.map((id) => [id, title] as const)),
);

type Props = {
  links: NavLink[];
  tool?: NavLink;
  mobile: boolean;
  onClose: () => void;
  onBack: () => void;
  onSelect: (link: NavLink, event: MouseEvent<HTMLButtonElement>) => void;
};

export default function Tools({ links, tool, mobile, onClose, onBack, onSelect }: Props) {
  const localize = useLocalize();
  const [query, setQuery] = useState('');
  const triggerId = mobile ? 'mtn-sidebar-toggle' : 'mtn-tools-trigger';
  const heading = useRef<HTMLHeadingElement>(null);
  const builder = tool?.id === 'agents';
  const toolId = tool?.id;
  const label = (link: NavLink) =>
    localize(link.id === 'bookmarks' ? 'com_ui_bookmarks' : link.title);
  const filter = query.trim().toLocaleLowerCase();
  const filtered = tool
    ? []
    : links.filter(
        (link) => link.id !== 'conversations' && label(link).toLocaleLowerCase().includes(filter),
      );
  const other = 'com_mtn_tools_other';
  const headings = [...groups.map(({ title }) => title), other] as const;

  useLayoutEffect(() => {
    heading.current?.focus();
  }, [toolId]);

  const dismiss = () => {
    onClose();
    requestAnimationFrame(() => document.getElementById(triggerId)?.focus());
  };

  return (
    <Ariakit.Dialog
      id="mtn-tools"
      open
      onClose={dismiss}
      modal={mobile}
      portal={mobile}
      backdrop={mobile ? <div className="mtn-tools-backdrop" /> : false}
      autoFocusOnShow={mobile}
      autoFocusOnHide={false}
      hideOnInteractOutside={mobile}
      aria-labelledby="mtn-tools-title"
      className={cn('mtn-tools', mobile && 'mtn-tools-drawer', builder && 'mtn-builder')}
    >
      <header className="mtn-tools-header">
        {tool && (
          <button
            type="button"
            className="mtn-tools-control"
            aria-label={localize('com_mtn_more_tools')}
            onClick={onBack}
          >
            <ArrowLeft size={18} className="rtl:rotate-180" aria-hidden="true" />
          </button>
        )}
        <h1
          id="mtn-tools-title"
          ref={heading}
          tabIndex={-1}
          className="min-w-0 flex-1 text-lg font-bold"
        >
          {tool ? label(tool) : localize('com_mtn_more_tools')}
        </h1>
        <button
          type="button"
          className="mtn-tools-control"
          aria-label={localize('com_ui_close')}
          onClick={dismiss}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="mtn-tools-body">
        {tool?.Component ? (
          <tool.Component />
        ) : (
          <div className="px-4 pb-4">
            <label className="mtn-tools-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={localize('com_mtn_find_tool')}
                placeholder={localize('com_mtn_find_tool')}
              />
            </label>
            {headings.map((group) => {
              const items = filtered.filter((link) => (groupById.get(link.id) ?? other) === group);
              if (items.length === 0) {
                return null;
              }
              return (
                <section key={group} className="mtn-tool-group">
                  <h2 className="mb-1 text-sm font-bold">{localize(group)}</h2>
                  <ul>
                    {items.map((link) => (
                      <li key={link.id}>
                        <button
                          type="button"
                          className="mtn-tool-row"
                          disabled={link.disabled}
                          onClick={(event) => onSelect(link, event)}
                        >
                          <link.icon size={18} aria-hidden="true" />
                          <span className="min-w-0 flex-1">{label(link)}</span>
                          <ChevronRight size={16} className="rtl:rotate-180" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {!filtered.length && (
              <p role="status" className="mt-4 text-sm">
                {localize('com_mtn_no_tools')}
              </p>
            )}
          </div>
        )}
      </div>
    </Ariakit.Dialog>
  );
}
