import { Select, SelectContent, type SelectContentProps, type SelectProps } from "./select";

/** `SelectContent` whose options stagger in on open. Reduced motion (and virtualized lists): none. */
export function AnimatedSelectContent(props: SelectContentProps) {
  return <SelectContent stagger {...props} />;
}

/** A Select (`items` API) whose options stagger in when the list opens. */
export function AnimatedSelect<T = string, I = T>({ contentProps, ...props }: SelectProps<T, I>) {
  return (
    <Select<T, I>
      {...(props as SelectProps<T, I>)}
      contentProps={{ stagger: true, ...contentProps }}
    />
  );
}
