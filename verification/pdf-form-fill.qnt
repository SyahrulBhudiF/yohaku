// Bounded abstraction of fillPdfFormBytes field validation and saving.
// requiredSatisfied, withinLimit, and validOption summarize the selected
// field's value against the PDF descriptor; rendering and PDF serialization
// are outside this model.
module pdf_form_fill {
  type State = {
    supported: bool,
    requiredSatisfied: bool,
    withinLimit: bool,
    validOption: bool,
    inputValue: int,
    phase: str,
    saved: bool,
    outputValue: int,
  }
  var s: State

  def validInput: bool = s.supported and s.requiredSatisfied and
    s.withinLimit and s.validOption

  action init = {
    nondet supported = Set(true, false).oneOf()
    nondet requiredSatisfied = Set(true, false).oneOf()
    nondet withinLimit = Set(true, false).oneOf()
    nondet validOption = Set(true, false).oneOf()
    nondet inputValue = Set(0, 1, 2).oneOf()
    s' = {
      supported: supported,
      requiredSatisfied: requiredSatisfied,
      withinLimit: withinLimit,
      validOption: validOption,
      inputValue: inputValue,
      phase: "validate",
      saved: false,
      outputValue: 0,
    }
  }

  action validate = all {
    s.phase == "validate",
    s' = s.with("phase", if (validInput) "ready" else "error"),
  }

  action save = all {
    s.phase == "ready",
    s' = s.with("phase", "saved")
      .with("saved", true)
      .with("outputValue", s.inputValue),
  }

  action step = any {
    validate,
    save,
    all { s.phase == "saved" or s.phase == "error", s' = s },
  }

  val invalidNeverSaved = validInput or not(s.saved)
  val saveRequiresValidInput = not(s.saved) or validInput
  val savedValuePreserved = not(s.saved) or s.outputValue == s.inputValue
}
