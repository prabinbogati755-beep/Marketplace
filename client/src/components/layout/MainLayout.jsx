import Navbar from "./Navbar";
import SecondaryNavbar from "./SecondaryNavbar";

function MainLayout({ children }) {
  return (
    <>
      <Navbar />
      <SecondaryNavbar />

      {children}
    </>
  );
}

export default MainLayout;