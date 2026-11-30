# Web Games Portal

A free, instant-play browser-games portal: players find and play HTML5 games that partner feeds supply, and the site earns from ads.

## Language

### Game supply

**Feed**:
An external partner catalog of HTML5 games that we embed unmodified from its own URLs, in return for a revenue share (e.g. Playgama, GamePix).
_Avoid_: Source, provider, distributor

**Game**:
One playable title in our Catalog, embedded from exactly one Feed; it is never deleted, only hidden or marked broken.
_Avoid_: Title, listing, item

**Catalog**:
All Games we hold, whatever their status.
_Avoid_: Library (reserved for a player's favorites and history)

**Category**:
One of our own fixed set of game groupings, each with its own page; a Game can be in several. Each Feed's genres are mapped onto Categories, so Categories never come straight from a Feed.
_Avoid_: Genre (that is the Feed's word)

**Tag**:
A finer descriptor of a Game taken from its Feed (e.g. "mahjong solitaire"); a Game has many.
_Avoid_: Keyword, label

**Hidden**:
A Game kept in the Catalog but not shown to players, always with a reason: it uses another company's brand, it is not Family-safe, it is hosted somewhere its Feed's revenue share may not cover, its Feed removed it, or a person hid it. A Game hidden by a person stays hidden whatever its Feed does.
_Avoid_: Deleted, blocked, removed

**Family-safe**:
Fit for a general audience of all ages: no horror, gore, adult or dating content, gambling, drugs or alcohol. Cartoon combat and shooting are allowed.
_Avoid_: Kid-safe, for kids (the site is not aimed at children)

**Feed sync**:
One run that brings a Feed's catalog into ours: it adds new Games, refreshes the details the Feed owns, and hides Games that are filtered out or gone from the Feed.
_Avoid_: Scrape, crawl

**Featured**:
A Game hand-picked to appear in the home page's featured row.
_Avoid_: Promoted, pinned

**Partner ID**:
The identifier a Feed gives us so plays of its games are attributed to us for revenue share (Playgama calls it `clid`).
_Avoid_: Affiliate code, publisher key
