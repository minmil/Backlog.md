import SegmentedControl from "../SegmentedControl.tsx";
import SelectControl from "../SelectControl.tsx";
import { useDisplayLanguage } from "./DisplayLanguageContext.tsx";

export default function LanguageToggle() {
	const { lang, setLang, displayLanguages } = useDisplayLanguage();
	if (displayLanguages.length < 2) return null;
	if (displayLanguages.length >= 3) return <SelectControl aria-label="Display language" minWidthClass="min-w-[90px]" value={lang ?? ""} onChange={(event) => setLang(event.target.value)}>{displayLanguages.map((code) => <option key={code} value={code}>{code.toUpperCase()}</option>)}</SelectControl>;
	return <SegmentedControl aria-label="Display language" value={lang} onChange={setLang} options={displayLanguages.map((code) => ({ value: code, label: code.toUpperCase() }))} />;
}
