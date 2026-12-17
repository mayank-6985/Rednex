import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { BrandLockup, BrandLogoMark } from './BrandLogo';

describe('BrandLogo', () => {
  it('renders accessible Sanolet BrandLockup and BrandLogoMark with clean assets and axe compliance', async () => {
    const { container } = render(
      <div>
        <BrandLockup subtitle="Operations Control" />
        <BrandLockup subtitle="Sales Order Summary" heading />
        <BrandLogoMark title="Sanolet" />
      </div>,
    );

    expect(screen.getAllByAltText('Sanolet')).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Sanolet' })).toBeInTheDocument();
    expect(screen.getByText('Operations Control')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: 'Sanolet' })).toHaveLength(3);

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('wires sanolet-mark.svg, PNG favicons, and Sanolet theme-color in index.html', () => {
    const htmlPath = path.resolve(process.cwd(), 'index.html');
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toContain('href="/sanolet-mark.svg"');
    expect(html).toContain('href="/favicon-32x32.png"');
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(html).toContain('name="theme-color" content="#0369a1"');
    expect(html).toContain('Sanolet — Operations');
  });
});
