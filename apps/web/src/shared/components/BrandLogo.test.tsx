import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { BrandLockup, BrandLogoMark } from './BrandLogo';

describe('BrandLogo', () => {
  it('renders accessible BrandLockup with unique SVG defs IDs when mounted multiple times', async () => {
    const { container } = render(
      <div>
        <BrandLockup subtitle="Operations Control" />
        <BrandLockup subtitle="Sales Order Summary" heading />
        <BrandLogoMark title="Rednex Pharma" />
      </div>,
    );

    expect(screen.getAllByText('Rednex Pharma')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Rednex Pharma' })).toBeInTheDocument();
    expect(screen.getByText('Operations Control')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Rednex Pharma' })).toBeInTheDocument();

    const linearGradientIds = Array.from(container.querySelectorAll('linearGradient')).map(
      (el) => el.id,
    );
    expect(linearGradientIds.length).toBe(3);
    expect(new Set(linearGradientIds).size).toBe(3);

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('wires rednex-logo.svg and PNG favicons in index.html', () => {
    const htmlPath = path.resolve(process.cwd(), 'index.html');
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toContain('href="/rednex-logo.svg"');
    expect(html).toContain('href="/favicon-32x32.png"');
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(html).toContain('name="theme-color" content="#0f766e"');
  });
});
