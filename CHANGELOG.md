# [1.5.0](https://github.com/cuongtransc/ct-obsidian-current-view/compare/1.4.0...1.5.0) (2026-12-24)


### Bug Fixes

* add error boundaries and debouncing to prevent crashes ([6948d51](https://github.com/cuongtransc/ct-obsidian-current-view/commit/6948d512db3d6c917aad3ea6d2d3ef2a77c3b981))
* **deps:** clear osv-scanner findings in the dev toolchain ([dc3e5fa](https://github.com/cuongtransc/ct-obsidian-current-view/commit/dc3e5fafccfe52bc13adc874cb6c45a6df65fc52))
* hide Lock Source option from context menu and notebook navigator ([0448b2c](https://github.com/cuongtransc/ct-obsidian-current-view/commit/0448b2cf5b72b57d8173246fb4255d31b7d73671))
* only force live preview for empty newly created files ([b5655ca](https://github.com/cuongtransc/ct-obsidian-current-view/commit/b5655ca2132f61cce25f962acebfc195d32f3f6d))
* prevent "tab is currently busy" by skipping guard on first encounter ([f2b258d](https://github.com/cuongtransc/ct-obsidian-current-view/commit/f2b258dcceab98b256ec63fc3519b599a823f1ed))
* repair deploy vault loop and make vault list editable ([43ae154](https://github.com/cuongtransc/ct-obsidian-current-view/commit/43ae154941e3a073310cd91396d5b64c1a3451dd))
* suppress redundant toast on header lock toggle ([727b62c](https://github.com/cuongtransc/ct-obsidian-current-view/commit/727b62c3b8d334222d9c0b7a245b0f3aac66630e))
* suppress spurious read-only notice when opening readonly notes ([890c4fe](https://github.com/cuongtransc/ct-obsidian-current-view/commit/890c4fea809da0b5e578432c77ccc766cc3ddb2a))
* update pinned tab spec to match implementation ([b903afa](https://github.com/cuongtransc/ct-obsidian-current-view/commit/b903afa56b17079c145c5e82cf4d1182b7848223))


### Features

* add mode readonly ([f0762f2](https://github.com/cuongtransc/ct-obsidian-current-view/commit/f0762f22f86acb755cc2cb333904b10ea5f5a209))
* add per-pane tab deduplication (mononote-style) ([e5225e7](https://github.com/cuongtransc/ct-obsidian-current-view/commit/e5225e70c0d896be2afd58ae377f3fac17832f82))
* add sub-folder unlock and reorganize codebase ([1c32be7](https://github.com/cuongtransc/ct-obsidian-current-view/commit/1c32be777269b522d23362ed068fd58a52b23cd0))
* add unlock/revert toggle to note view header ([ad31476](https://github.com/cuongtransc/ct-obsidian-current-view/commit/ad314760835dbd5597ae04dbd83178dc64879ea0))
* allow unlock note in readonly folder ([491bd35](https://github.com/cuongtransc/ct-obsidian-current-view/commit/491bd35fa2e08ae9ef5390283b8e5ca7a06b02cc))
* open newly created notes in Live Preview mode ([be11ec4](https://github.com/cuongtransc/ct-obsidian-current-view/commit/be11ec4766af598c38066b7b0c67bb10c416a2a8))
* prevent deletion of read-only items ([1d85162](https://github.com/cuongtransc/ct-obsidian-current-view/commit/1d851622f17b3529ee3ac5c23b22cb3503013a28))
* prevent readonly move ([7036b27](https://github.com/cuongtransc/ct-obsidian-current-view/commit/7036b27f3f507d54dac64f9aaecd18ec8ff7ac7b))


### Performance Improvements

* drop dead aria-label write from header sync hot path ([6038436](https://github.com/cuongtransc/ct-obsidian-current-view/commit/6038436dce948b02296896ec74ad8f67dcbf689a))
* optimize hot path, DOM operations, and data structures ([fe1f75c](https://github.com/cuongtransc/ct-obsidian-current-view/commit/fe1f75c5b8402ef01ef138fb987faf85bfbec6e1))

# [1.4.0](https://github.com/LucEast/obsidian-current-view/compare/1.3.0...1.4.0) (2026-02-01)


### Bug Fixes

* create beta releases as normal GitHub releases for Obsidian compatibility ([ccc0ab7](https://github.com/LucEast/obsidian-current-view/commit/ccc0ab71c7e4b55cd8672d507a6fa07c3e4dc949))


### Features

* add manifest-beta.json for BRAT compatibility ([9355290](https://github.com/LucEast/obsidian-current-view/commit/935529078225756c05004a5257e103dde0c57b56))

# [1.3.0](https://github.com/LucEast/obsidian-current-view/compare/1.2.0...1.3.0) (2026-01-31)


### Features

* add Notebook Navigator plugin compatibility ([4b6cf13](https://github.com/LucEast/obsidian-current-view/commit/4b6cf13cd56a9715d2af85ee59af75f05c4fb3fa))
* added Notebook-Navigator support ([64454c7](https://github.com/LucEast/obsidian-current-view/commit/64454c7e8436f2f90e2ffb3f6972fbdaf7f09305))

# [1.3.0-beta.3](https://github.com/LucEast/obsidian-current-view/compare/1.3.0-beta.2...1.3.0-beta.3) (2026-02-01)


### Features

* add manifest-beta.json for BRAT compatibility ([9355290](https://github.com/LucEast/obsidian-current-view/commit/9355290))

# [1.3.0-beta.2](https://github.com/LucEast/obsidian-current-view/compare/1.3.0-beta.1...1.3.0-beta.2) (2026-02-01)


### Bug Fixes

* create beta releases as normal GitHub releases for Obsidian compatibility ([ccc0ab7](https://github.com/LucEast/obsidian-current-view/commit/ccc0ab71c7e4b55cd8672d507a6fa07c3e4dc949))

# [1.3.0-beta.1](https://github.com/LucEast/obsidian-current-view/compare/1.2.0...1.3.0-beta.1) (2026-01-31)


### Features

* add Notebook Navigator plugin compatibility ([4b6cf13](https://github.com/LucEast/obsidian-current-view/commit/4b6cf13cd56a9715d2af85ee59af75f05c4fb3fa))
* added Notebook-Navigator support ([64454c7](https://github.com/LucEast/obsidian-current-view/commit/64454c7e8436f2f90e2ffb3f6972fbdaf7f09305))

# [1.2.0-beta.2](https://github.com/LucEast/obsidian-current-view/compare/1.2.0-beta.1...1.2.0-beta.2) (2026-01-31)


### Features

* added Notebook-Navigator support ([64454c7](https://github.com/LucEast/obsidian-current-view/commit/64454c7e8436f2f90e2ffb3f6972fbdaf7f09305))

# [1.2.0-beta.1](https://github.com/LucEast/obsidian-current-view/compare/1.1.1...1.2.0-beta.1) (2026-01-18)


### Features

* add Notebook Navigator plugin compatibility ([4b6cf13](https://github.com/LucEast/obsidian-current-view/commit/4b6cf13cd56a9715d2af85ee59af75f05c4fb3fa))

# [1.2.0](https://github.com/LucEast/obsidian-current-view/compare/1.1.1...1.2.0) (2026-01-18)


### Bug Fixes

* use raw frontmatter value for view mode resolution ([ba4f2bb](https://github.com/LucEast/obsidian-current-view/commit/ba4f2bb10af25f98f4cc606ea1ed613543edf9d5))


### Features

* add beta branch for prereleases ([8e3b4e1](https://github.com/LucEast/obsidian-current-view/commit/8e3b4e1931b7bc02c1e2f869ebfa57b67911de66))

## [1.1.1](https://github.com/LucEast/obsidian-current-view/compare/1.1.0...1.1.1) (2025-12-20)


### Bug Fixes

* store file locks as exact patterns and migrate legacy entries ([ae1abc8](https://github.com/LucEast/obsidian-current-view/commit/ae1abc8aae9018e02fe162d53a7f329d038e969a))

# [1.1.0](https://github.com/LucEast/obsidian-current-view/compare/1.0.11...1.1.0) (2025-12-20)


### Bug Fixes

* address type issues for explorer icons ([168194d](https://github.com/LucEast/obsidian-current-view/commit/168194d5d0bf1bb5e7e7f8ba237c3348a5de2983))
* apply folder locks recursively and show frontmatter icons ([3f28dfc](https://github.com/LucEast/obsidian-current-view/commit/3f28dfcd6ec487659aed09776c81457ffbe9dbf2))
* ensure lock icons attach in explorer ([de1ab2e](https://github.com/LucEast/obsidian-current-view/commit/de1ab2e6d6ee72a1c23039c58416a251ab989cab))
* initialize view state to apply folder locks ([650e2bb](https://github.com/LucEast/obsidian-current-view/commit/650e2bb713024b5f4e43ee049e311c1b7cf75ad0))
* match folder locks by path to apply recursively ([1c8d5c3](https://github.com/LucEast/obsidian-current-view/commit/1c8d5c3e775a3c965dc752e42b312b3d958ecc13))
* normalize paths case-insensitively for folder locks ([451aa46](https://github.com/LucEast/obsidian-current-view/commit/451aa468c6c7812da08e7ec9edbf794dcb994436))
* normalize paths when locking folders/files ([c280395](https://github.com/LucEast/obsidian-current-view/commit/c280395649bebd40ee42b21285a339fbad20fb55))
* recurse folder locks and clean up on unload ([cb67777](https://github.com/LucEast/obsidian-current-view/commit/cb677776174a89c40a24816413ccd157cb117406))
* target file explorer title element for lock icons ([f890f21](https://github.com/LucEast/obsidian-current-view/commit/f890f2106dd2428bcb55b49df3deaba94da58fd8))
* type annotate context menu handlers ([166dfc5](https://github.com/LucEast/obsidian-current-view/commit/166dfc5c12976bb8b5bbdc1007b9587ad616cd62))


### Features

* improve lock UX with icons and notices ([1bb94d3](https://github.com/LucEast/obsidian-current-view/commit/1bb94d3f81527e6dc9f9c0f09c8884c6bfb7c1bb))
* lock view mode from file explorer ([d00d227](https://github.com/LucEast/obsidian-current-view/commit/d00d227f42e997facc4ac57e8655cdf560b7cef1))

## [1.0.11](https://github.com/LucEast/obsidian-current-view/compare/1.0.10...1.0.11) (2025-12-18)


### Bug Fixes

* trigger release for dependency updates ([f770995](https://github.com/LucEast/obsidian-current-view/commit/f77099580534547e7a1d898585d91698ef09152a))

## [1.0.10](https://github.com/LucEast/obsidian-current-view/compare/1.0.9...1.0.10) (2025-07-06)


### Bug Fixes

* Removed Setting Heading (Issue: [#15](https://github.com/LucEast/obsidian-current-view/issues/15)) ([152c4e9](https://github.com/LucEast/obsidian-current-view/commit/152c4e91f3c92e59c9632d5c3bbf8b66dbf2bfeb))

## [1.0.9](https://github.com/LucEast/obsidian-current-view/compare/1.0.8...1.0.9) (2025-06-28)


### Bug Fixes

* Fixed Issue [#13](https://github.com/LucEast/obsidian-current-view/issues/13) ([752d424](https://github.com/LucEast/obsidian-current-view/commit/752d42463a1d72d90525af6e9e48f5599c59529a))

## [1.0.8](https://github.com/LucEast/obsidian-current-view/compare/1.0.7...1.0.8) (2025-06-28)


### Bug Fixes

* Fixed Issue [#11](https://github.com/LucEast/obsidian-current-view/issues/11) ([31469d0](https://github.com/LucEast/obsidian-current-view/commit/31469d0ca7af68203ef0caa61ea1ca1a04793cc7))

## [1.0.7](https://github.com/LucEast/obsidian-current-view/compare/1.0.6...1.0.7) (2025-05-21)


### Bug Fixes

* refactored, commented and improved code ([8313874](https://github.com/LucEast/obsidian-current-view/commit/8313874268da105d66e8d199cb9249ab490166d4))

## [1.0.6](https://github.com/LucEast/obsidian-current-view/compare/1.0.5...1.0.6) (2025-05-18)


### Bug Fixes

* changed description ([7314823](https://github.com/LucEast/obsidian-current-view/commit/731482394aa9af599e486d9daedf5bb16940e56c))

## [1.0.5](https://github.com/LucEast/obsidian-current-view/compare/1.0.4...1.0.5) (2025-05-18)


### Bug Fixes

* changed id to respect Developer policies ([ac9b721](https://github.com/LucEast/obsidian-current-view/commit/ac9b721db97b111eca5717e429a204bbb691b753))

## [1.0.4](https://github.com/LucEast/obsidian-current-view/compare/1.0.3...1.0.4) (2025-05-18)


### Bug Fixes

* added CHANGELOG.md to .releaserc ([cdb56d1](https://github.com/LucEast/obsidian-current-view/commit/cdb56d12d340cf5ad6b7af7ced551e820671a2f5))

## [1.0.1](https://github.com/LucEast/obsidian-current-view/compare/1.0.0...1.0.1) (2025-05-17)


### Bug Fixes

* fixed workflow ([73ad666](https://github.com/LucEast/obsidian-current-view/commit/73ad666fedf55fb647a53ec42bce8d879df571ff))
* fixed workflow ([61c518f](https://github.com/LucEast/obsidian-current-view/commit/61c518f057cbf615a126d65b6670623fb34e9f6a))

# 1.0.0 (2025-05-17)


### Bug Fixes

* Initial commit ([8c1f976](https://github.com/LucEast/obsidian-current-view/commit/8c1f976523cdfef2fbfe608239f4601238b62bd3))
* Initial commit ([e35825b](https://github.com/LucEast/obsidian-current-view/commit/e35825b83fd02ea9cd059dd17288fc755d4ba50b))
* Initial commit ([0878fd1](https://github.com/LucEast/obsidian-current-view/commit/0878fd12704381c8e98e8bbffde10ed0a5b61362))
* Initial commit ([4d5c4ab](https://github.com/LucEast/obsidian-current-view/commit/4d5c4ab38f01adc0bdedb28ff0a3d32787490764))
* Initial commit ([83d9739](https://github.com/LucEast/obsidian-current-view/commit/83d97390d6d92b6c15eee3688b2f687fba1197c4))
* Initial Commit ([d808f30](https://github.com/LucEast/obsidian-current-view/commit/d808f30316651b03bd36e82d0fa8d09d69204d42))
* Initial Commit ([76e7d81](https://github.com/LucEast/obsidian-current-view/commit/76e7d812d082c0dd623149ebeb1c3d4072b3e30c))
