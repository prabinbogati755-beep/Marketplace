import Navbar from "./Navbar";
import AssistantChatWidget from "../AssistantChatWidget";

function MainLayout({ children }) {
  return (
    <>
      <Navbar />
      {children}
      <AssistantChatWidget />
    </>
  );
}

export default MainLayout;