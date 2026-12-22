import {
  Button,
  Select,
  Tabs,
  TabList,
  TabPanel,
  TabPanels,
  Tab,
  useDisclosure,
} from "@chakra-ui/react";
import { getEnumKeys, PlayerState } from "jparty-shared";
import { useContext, useState } from "react";

import PlayerSettings from "./PlayerSettings";
import PlayerSheet from "./PlayerSheet";
import FitScreen from "../common/FitScreen";
import { LayoutContext } from "../common/Layout";
import MenuPanel_Credits from "../common/MenuPanel_Credits";
import MenuPanel_Debug from "../common/MenuPanel_Debug";
import MenuPanel_Feedback from "../common/MenuPanel_Feedback";
import { DebugCommand, handleDebugCommand } from "../../misc/debug-command";
import { Layer } from "../../misc/ui-constants";

export default function PlayerMenu() {
  const context = useContext(LayoutContext);
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [tabIndex, setTabIndex] = useState(0);

  const debugPlayerStateSelect = (
    <Select
      value={context.sessionPlayers["socket1"]?.state}
      _hover={{ opacity: 1 }}
      onChange={(e) =>
        handleDebugCommand(
          DebugCommand.UpdatePlayerState,
          parseInt(e.target.value)
        )
      }
    >
      {getEnumKeys(PlayerState).map((_) => {
        const state: PlayerState = parseInt(_);
        return (
          <option key={state} value={state}>
            {PlayerState[state]}
          </option>
        );
      })}
    </Select>
  );

  const zIndex = context.debugMode ? Layer.Fixed : Layer.Middle;

  return (
    <>
      <Button
        onClick={onOpen}
        zIndex={zIndex}
        className={"menu-button"}
      >
        Menu
      </Button>

      <Tabs index={tabIndex} onChange={setTabIndex} variant={"unstyled"} isLazy>
        <PlayerSheet
          label={"Menu"}
          isOpen={isOpen}
          onClose={onClose}
          header={
            <TabList className={"player-sheet-tabs"}>
              <Tab>Settings</Tab>
              <Tab>Feedback</Tab>
              <Tab>Credits</Tab>
              {context.debugMode && <Tab>Debug</Tab>}
            </TabList>
          }
        >
          <TabPanels className={"player-sheet-body"}>
            {[<PlayerSettings />, <MenuPanel_Feedback />, <MenuPanel_Credits />].map(
              (panel, index) => (
                <TabPanel key={index}>
                  <FitScreen>{panel}</FitScreen>
                </TabPanel>
              )
            )}

            {/* no player will ever see this one, so it's allowed to scroll */}
            {context.debugMode && (
              <TabPanel className={"debug-panel"}>
                <Tabs>
                  <TabPanels>
                    <MenuPanel_Debug
                      customDebugElement={debugPlayerStateSelect}
                    />
                  </TabPanels>
                </Tabs>
              </TabPanel>
            )}
          </TabPanels>
        </PlayerSheet>
      </Tabs>
    </>
  );
}
