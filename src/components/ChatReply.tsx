import { memo } from 'react';
import Markdown, { type Components } from 'react-markdown';

const allowedElements = [
  'p', 'strong', 'em', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'br', 'hr', 'a',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
];

const heading: Components['h3'] = ({ children }) => <h3>{children}</h3>;
const components: Components = {
  h1: heading,
  h2: heading,
  h3: heading,
  h4: heading,
  h5: heading,
  h6: heading,
  a: ({ href, children }) => href
    ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
    : <span>{children}</span>,
};

const webLink = (url: string) => /^https?:\/\//i.test(url) ? url : undefined;

export const ChatReply = memo(function ChatReply({ text }: { text: string }) {
  return (
    <div className="chat-content chat-content--formatted">
      <Markdown
        allowedElements={allowedElements}
        components={components}
        skipHtml
        unwrapDisallowed
        urlTransform={webLink}
      >
        {text}
      </Markdown>
    </div>
  );
});
