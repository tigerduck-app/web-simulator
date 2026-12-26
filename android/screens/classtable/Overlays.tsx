import { AddCourseSheet } from './AddCourseSheet';
import { ClubsSheet } from './ClubsSheet';
import { CodeSheets } from './CodeSheets';
import { Scanner } from './Scanner';
import { useTables } from './state';

/** What the class table's menus open over any page, for the tab's own menu opens some of it from anywhere. */
export function TableOverlays() {
  const { opened, open, share } = useTables();
  const close = () => open(undefined);
  return (
    <>
      <Scanner isOpen={opened === 'scanner'} onClose={close} onShare={() => share('penPal')} />
      <CodeSheets onScan={() => open('scanner')} />
      <ClubsSheet isOpen={opened === 'clubs'} onClose={close} />
      <AddCourseSheet isOpen={opened === 'course'} onClose={close} />
    </>
  );
}
