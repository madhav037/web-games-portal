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

**Featured**:
A Game hand-picked to appear in the home page's featured row.
_Avoid_: Promoted, pinned

**Partner ID**:
The identifier a Feed gives us so plays of its games are attributed to us for revenue share (Playgama calls it `clid`).
_Avoid_: Affiliate code, publisher key
