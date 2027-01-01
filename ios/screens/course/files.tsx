import { useEffect, useRef } from 'react';
import type { MoodleFile } from '../../lib/demo';
import { picturesLater } from '../../lib/background';
import { later } from '../../lib/later';
import { withMark } from '../../lib/phoneState';
import { busy } from '../../lib/springs';
import { useShows } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Downloads, fileKey, kindOf, type FileRef } from './moodle';

const CodeViewer = later(() => import('./CodeViewer').then((module) => module.default));
const ArchiveBrowser = later(() => import('./ArchiveBrowser').then((module) => module.default));
const FilePreview = later(() => import('./FilePreview').then((module) => module.default));

const BODIES = import.meta.glob('../../../demo/files/*', { eager: true, query: '?url&no-inline', import: 'default' }) as Record<string, string>;
picturesLater(Object.entries(BODIES).flatMap(([path, url]) => (/\.(svg|png)$/.test(path) ? url : [])));
/** Where a file of demo/files is. */
export const bodyUrl = (body: string) => BODIES[`../../../demo/files/${body}`];

const loadText = async (src: string) => (await fetch(src)).text();
/** What Quick Look draws from its text. */
const READS = /\.csv$/i;
const loadPicture = (src: string) => Object.assign(new Image(), { src }).decode();

/** `picture`: the address of one that the visitor picked. */
type Shown = Pick<MoodleFile, 'name' | 'body' | 'entries'> & { picture?: string };
/** Opens a file over the whole screen, once it is read: source code and text in the app's own viewer, an archive as its list, any other as its picture. */
export function useShowFile(): (file: Shown) => void {
  const { sheet } = useOverlays();
  const reading = useRef(false);
  // A file that is read after its page has gone, or behind another tab, opens over nothing.
  const shows = useShows();
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = shows;
    return () => void (isOpen.current = false);
  }, [shows]);
  const read = async (file: Shown) => {
    if (file.entries) return <ArchiveBrowser name={file.name} entries={file.entries} />;
    if (!file.picture && ['other', 'text'].includes(kindOf(file.name))) return <CodeViewer name={file.name} source={await loadText(bodyUrl(file.body!))} />;
    const src = file.picture ?? bodyUrl(file.body!);
    if (!file.picture && READS.test(file.name)) return <FilePreview name={file.name} src={src} source={await loadText(src)} />;
    // Quick Look opens a broken file that the visitor picked, too, and shows its name.
    await (file.picture ? loadPicture(src).catch(() => {}) : loadPicture(src));
    return <FilePreview name={file.name} src={src} />;
  };
  return (file) => {
    if (reading.current) return;
    reading.current = true;
    busy(1);
    void read(file).then((page) => isOpen.current && sheet(page, { full: true }), () => {}).finally(() => {
      reading.current = false;
      busy(-1);
    });
  };
}

/** The files the student has downloaded, and a tap on one: it downloads, then opens. */
export function useFiles() {
  const [downloads, setDownloads] = Downloads.useValue();
  const show = useShowFile();
  const download = (item: FileRef) => setDownloads((all) => new Set(all).add(fileKey(item)));
  return {
    has: (item: FileRef) => downloads.has(fileKey(item)),
    download,
    remove: (item: FileRef) => setDownloads((all) => withMark(all, fileKey(item), false)),
    open: (item: FileRef) => {
      download(item);
      show(item.file);
    },
  };
}
