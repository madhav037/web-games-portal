import { SurpriseMe } from './surprise-me';
import { KeepPlayingAndMoods } from '../home/keep-playing-and-moods';
import { LazyKeepPlayingSlot } from '../home/lazy-keep-playing-slot';
import { MosaicSection } from '../home/mosaic-section';
import { PickBand } from '../home/pick-band';
import { SearchField } from '../layout/search-field';
import { loadOptional } from '../../lib/api';
import { listPicksOrNone } from '../../lib/games';

const mosaicSize = 9;

export async function WrongTurn({
  title = 'Wrong turn',
  line = 'That page isn’t in the arcade.',
}: {
  title?: string;
  line?: string;
}) {
  const [[pick], picks] = await Promise.all([
    loadOptional('Today’s pick', async (api) => [await api.getTodaysPick()]),
    listPicksOrNone(mosaicSize + 1),
  ]);
  const mosaic = picks.filter(({ slug }) => slug !== pick?.slug).slice(0, mosaicSize);
  return (
    <main className="pb-6">
      <PickBand game={pick} label={title}>
        <h1 className="text-display-2xl">{title}</h1>
        <p className="mt-2 max-w-[32ch] font-bold md:mt-3 md:text-xl">
          {line}
          {pick ? <> Today’s pick is {pick.title}.</> : null}
        </p>
        <div className="mt-5 flex max-w-120 flex-wrap items-center gap-3 md:mt-7">
          <SearchField className="min-w-0 flex-[1_1_220px]" />
          <SurpriseMe />
        </div>
      </PickBand>
      <div className="page-container">
        <div className={pick ? 'pt-17 md:pt-22' : 'pt-10 md:pt-12'}>
          <MosaicSection id="try-these" title="Or try these" games={mosaic} now={Date.now()} />
          <KeepPlayingAndMoods
            Slot={LazyKeepPlayingSlot}
            className={mosaic.length > 0 ? 'mt-10 md:mt-12' : ''}
          />
        </div>
      </div>
    </main>
  );
}
