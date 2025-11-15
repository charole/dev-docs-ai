'use client';

import { trpc } from '../lib/trpc';
import styles from '../app/page.module.css';

export function LinksList() {
  const { data: links, isLoading, error } = trpc.links.list.useQuery();

  if (isLoading) {
    return <div style={{ color: '#666' }}>Loading links...</div>;
  }

  if (error) {
    return (
      <div style={{ color: '#ff6b6b' }}>
        Error loading links: {error.message}
        <br />
        Make sure the NestJS API is running on port 3000.
      </div>
    );
  }

  if (!links || links.length === 0) {
    return (
      <div style={{ color: '#666' }}>
        No links available. Make sure the NestJS API is running on port 3000.
      </div>
    );
  }

  return (
    <div className={styles.ctas}>
      {links.map((link) => (
        <a
          key={link.id}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          title={link.description}
          className={styles.secondary}
        >
          {link.title}
        </a>
      ))}
    </div>
  );
}
