import { brand } from '../design-system';

/** The name set as a logo: lower case with a full stop, like the rest of the brand's copy. */
export default function Wordmark() {
  return <span>coffee<span style={{ color: brand.primary }}>peek.</span></span>;
}
