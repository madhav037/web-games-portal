import { ga4MeasurementId } from '../../../lib/ga4';
import { TextLink } from '../../legal/text-link';
import { Card } from '../../ui/card';

export function Ga4Card() {
  return (
    <section aria-labelledby="ga4-heading">
      <Card className="h-full content-start">
        <h2 id="ga4-heading" className="text-display-sm">
          Visitors
        </h2>
        {ga4MeasurementId ? (
          <>
            <p className="text-sm text-soft">
              Visitors, traffic sources and countries stay in GA4. This page never copies them.
            </p>
            <p>
              <TextLink href="https://analytics.google.com/analytics/web/" newTab>
                Visitors, sources and countries in Google Analytics
              </TextLink>
            </p>
          </>
        ) : (
          <p className="text-sm font-bold">
            Google Analytics is not set up yet; the owner adds the measurement ID.
          </p>
        )}
      </Card>
    </section>
  );
}
