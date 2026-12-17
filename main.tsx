import { createRoot } from "react-dom/client";
import "./globals.css";
import Market,{Walkthrough} from "./Market";
const guide=new URLSearchParams(location.search).get('guide')==='1';
createRoot(document.getElementById("root")!).render(guide?<Walkthrough/>:<Market/>);
