# lucide-react for icons

The web app draws its icons with `lucide-react`, chosen by the user during the spec 2 grilling (2026-11-30) and recorded as decision T20 in the technical design. The design needs an icon for each of the 17 Categories, plus interface icons such as search, home, back, fullscreen, share and close. Lucide covers all of them in one consistent stroke style, and the spec 2 mockups were drawn with its shapes. Each icon is its own ES module, so only the icons the site imports reach the bundle, which keeps the 150 KB first-load JavaScript budget safe.

Code never imports from `lucide-react` directly. It goes through one `Icon` component in `apps/web/components/ui/`, which maps our icon names (including one per Category slug) to Lucide icons and sets the stroke width and size from the design tokens. Swapping the icon set later then means changing that one file.

We considered hand-drawn SVGs, which mean more work and drift in style, as well as Heroicons and Phosphor, which have no clear advantage and cover fewer of our Categories.
