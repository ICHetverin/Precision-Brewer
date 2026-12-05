import { Image, type ImageProps } from '@mantine/core';

const FALLBACK =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='450' viewBox='0 0 800 450'><rect width='800' height='450' fill='#ececea'/><text x='400' y='255' font-size='96' text-anchor='middle'>☕</text></svg>`,
  );

type Props = Omit<ImageProps, 'src' | 'fallbackSrc'> & { src?: string; alt: string };

export function CoverImage({ src, alt, ...rest }: Props) {
  return <Image src={src || null} fallbackSrc={FALLBACK} alt={alt} fit="cover" {...rest} />;
}
