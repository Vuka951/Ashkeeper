use super::{confirm, Mode, Permissions, Workspace};
use rfd::{AsyncMessageDialog, MessageButtons, MessageDialogResult};

#[derive(Clone, Copy)]
pub(super) enum Access {
    Search,
    Create,
    Append,
    Edit,
    Copy,
    Move,
}

impl Access {
    fn scope(self) -> &'static str {
        match self {
            Self::Search => "file and folder name searches here and in subfolders",
            Self::Create => "creating subfolders here",
            Self::Append => "appending text to notes here",
            Self::Edit => "editing text and Markdown notes here and in subfolders",
            Self::Copy => "copying matching files here",
            Self::Move => "moving the Keeper’s latest copies into new or existing subfolders here",
        }
    }
    fn remember(self, p: &mut Permissions) -> Result<(), String> {
        let mode = match self {
            Self::Search => Some(&mut p.find),
            Self::Create => Some(&mut p.create),
            Self::Append => Some(&mut p.append),
            Self::Edit => p.edit.as_mut(),
            Self::Copy => p.duplicate.as_mut(),
            Self::Move => p.move_copies.as_mut(),
        }
        .filter(|m| **m == Mode::Ask)
        .ok_or("Permission changed. Try again.")?;
        *mode = Mode::Allow;
        Ok(())
    }
}

impl Workspace {
    pub(super) async fn ask(
        &self,
        id: &str,
        access: Access,
        title: &str,
        details: String,
    ) -> Result<bool, String> {
        let chat = {
            let lock = self.0.lock().map_err(|_| "Folder unavailable.")?;
            lock.as_ref()
                .filter(|g| g.id == id)
                .ok_or("Folder disconnected.")?
                .permissions
                .chat
        };
        // The separate command editor has its own explicit permission settings.
        if !chat {
            return Ok(confirm(title, details).await);
        }
        let once = "Allow once";
        let remember = "Allow for this chat";
        let answer=AsyncMessageDialog::new()
            .set_title(title)
            .set_description(format!("{details}\n\n“{remember}” also allows {} until you leave this chat or disconnect the folder.",access.scope()))
            .set_buttons(MessageButtons::YesNoCancelCustom(once.into(),remember.into(),"Cancel".into()))
            .show().await;
        match answer {
            MessageDialogResult::Custom(label) if label == once => Ok(true),
            MessageDialogResult::Custom(label) if label == remember => {
                let mut lock = self.0.lock().map_err(|_| "Folder unavailable.")?;
                let g = lock
                    .as_mut()
                    .filter(|g| g.id == id)
                    .ok_or("Folder disconnected.")?;
                access.remember(&mut g.permissions)?;
                Ok(true)
            }
            MessageDialogResult::Yes => Ok(true),
            _ => Ok(false),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chat_permissions_are_per_action_and_never_unblock_a_denial() {
        let mut p: Permissions = serde_json::from_str(
            r#"{"chat":true,"find":"ask","create":"block","append":"ask","edit":"ask"}"#,
        )
        .unwrap();
        Access::Search.remember(&mut p).unwrap();
        assert_eq!(p.find, Mode::Allow);
        assert_eq!(p.edit, Some(Mode::Ask));
        assert_eq!(p.append, Mode::Ask);
        assert!(Access::Create.remember(&mut p).is_err());
        assert!(Access::Copy.remember(&mut p).is_err());
        assert_eq!(p.create, Mode::Block);
    }
}
