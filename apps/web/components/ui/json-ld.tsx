type Props = { items: object[] };

export function JsonLd({ items }: Props) {
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': items });
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json.replace(/</g, '\\u003c') }}
    />
  );
}
